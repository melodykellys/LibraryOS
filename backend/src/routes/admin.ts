import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../async-handler.js";
import { requireAdmin, requireAuth } from "../auth/middleware.js";
import { inTransaction, pool } from "../db.js";
import { HttpError } from "../errors.js";

const router = Router();
const fileActionSchema = z.object({ fileId: z.string().uuid() });

router.use(requireAuth, requireAdmin);

router.get(
  "/users",
  asyncHandler(async (_req, res) => {
    const result = await pool.query(
      `SELECT id, display_name AS "displayName", email, role,
              is_disabled AS "isDisabled", created_at AS "createdAt"
       FROM users
       ORDER BY created_at DESC, id`,
    );
    res.json({ ok: true, users: result.rows });
  }),
);

router.post(
  "/delete",
  asyncHandler(async (req, res) => {
    const body = fileActionSchema.safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, "A valid fileId is required");
    }
    const file = await updateFileStatus(body.data.fileId, req.user!.id, "deleted");
    res.json({ ok: true, file });
  }),
);

router.post(
  "/restore",
  asyncHandler(async (req, res) => {
    const body = fileActionSchema.safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, "A valid fileId is required");
    }
    const file = await updateFileStatus(body.data.fileId, req.user!.id, "active");
    res.json({ ok: true, file });
  }),
);

router.post(
  "/verify",
  asyncHandler(async (req, res) => {
    const body = fileActionSchema.safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, "A valid fileId is required");
    }
    const file = await inTransaction(async (client) => {
      const current = await client.query<{
        exam: string;
        subject: string;
        question_count: number | null;
        verified: boolean;
      }>("SELECT exam, subject, question_count, verified FROM files WHERE id = $1 FOR UPDATE", [
        body.data.fileId,
      ]);
      const row = current.rows[0];
      if (!row) {
        throw new HttpError(404, "File not found");
      }
      if (row.verified) {
        throw new HttpError(409, "File is already verified");
      }

      await client.query("UPDATE files SET verified = TRUE WHERE id = $1", [body.data.fileId]);
      const activityId = randomUUID();
      await client.query(
        `INSERT INTO activity_logs
         (id, actor_id, action, file_id, exam, subject, question_count)
         VALUES ($1, $2, 'verified', $3, $4, $5, $6)`,
        [
          activityId,
          req.user!.id,
          body.data.fileId,
          row.exam,
          row.subject,
          row.question_count,
        ],
      );
      await client.query("SELECT pg_notify('activity_new', $1)", [activityId]);
      return { id: body.data.fileId, verified: true };
    });

    res.json({ ok: true, file });
  }),
);

router.post(
  "/disable-user",
  asyncHandler(async (req, res) => {
    const body = z.object({ userId: z.string().uuid() }).safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, "A valid userId is required");
    }
    if (body.data.userId === req.user!.id) {
      throw new HttpError(400, "You cannot disable your own account");
    }

    await inTransaction(async (client) => {
      const target = await client.query<{ role: string; is_disabled: boolean }>(
        "SELECT role, is_disabled FROM users WHERE id = $1 FOR UPDATE",
        [body.data.userId],
      );
      const user = target.rows[0];
      if (!user) {
        throw new HttpError(404, "User not found");
      }
      if (user.role === "admin") {
        throw new HttpError(400, "Admin accounts cannot be disabled through this endpoint");
      }
      if (user.is_disabled) {
        throw new HttpError(409, "User is already disabled");
      }

      await client.query(
        "UPDATE users SET is_disabled = TRUE, updated_at = NOW() WHERE id = $1",
        [body.data.userId],
      );
      const activityId = randomUUID();
      await client.query(
        `INSERT INTO activity_logs (id, actor_id, action, target_user_id)
         VALUES ($1, $2, 'user_disabled', $3)`,
        [activityId, req.user!.id, body.data.userId],
      );
      await client.query("SELECT pg_notify('activity_new', $1)", [activityId]);
    });

    res.json({ ok: true, userId: body.data.userId, isDisabled: true });
  }),
);

async function updateFileStatus(
  fileId: string,
  actorId: string,
  status: "active" | "deleted",
): Promise<{ id: string; status: "active" | "deleted" }> {
  const action = status === "deleted" ? "deleted" : "restored";
  return inTransaction(async (client) => {
    const current = await client.query<{
      exam: string;
      subject: string;
      question_count: number | null;
      status: "active" | "deleted";
    }>(
      "SELECT exam, subject, question_count, status FROM files WHERE id = $1 FOR UPDATE",
      [fileId],
    );
    const row = current.rows[0];
    if (!row) {
      throw new HttpError(404, "File not found");
    }
    if (row.status === status) {
      throw new HttpError(409, `File is already ${status}`);
    }

    await client.query("UPDATE files SET status = $1 WHERE id = $2", [status, fileId]);
    const activityId = randomUUID();
    await client.query(
      `INSERT INTO activity_logs
       (id, actor_id, action, file_id, exam, subject, question_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [activityId, actorId, action, fileId, row.exam, row.subject, row.question_count],
    );
    await client.query("SELECT pg_notify('activity_new', $1)", [activityId]);
    return { id: fileId, status };
  });
}

export default router;
