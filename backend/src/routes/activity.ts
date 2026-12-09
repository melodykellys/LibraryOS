import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../async-handler.js";
import { requireAuth } from "../auth/middleware.js";
import { createOneTimeToken, hashOneTimeToken } from "../auth/tokens.js";
import { pool } from "../db.js";
import { HttpError } from "../errors.js";

const router = Router();

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const rawLimit = req.query.limit;
    let limit = 50;
    if (rawLimit !== undefined) {
      if (typeof rawLimit !== "string" || !/^\d+$/.test(rawLimit)) {
        throw new HttpError(400, "Invalid activity limit");
      }
      limit = Number(rawLimit);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
        throw new HttpError(400, "Activity limit must be between 1 and 50");
      }
    }

    const result = await pool.query(
      `SELECT a.id, a.action, a.file_id AS "fileId", a.target_user_id AS "targetUserId",
              a.exam, a.subject, a.question_count AS "questionCount",
              a.created_at AS "createdAt", actor.display_name AS "actorName",
              target.display_name AS "targetUserName"
       FROM activity_logs a
       LEFT JOIN users actor ON actor.id = a.actor_id
       LEFT JOIN users target ON target.id = a.target_user_id
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $1`,
      [limit],
    );
    res.json({ ok: true, activities: result.rows });
  }),
);

router.post(
  "/stream-ticket",
  requireAuth,
  asyncHandler(async (req, res) => {
    const ticket = createOneTimeToken();
    await pool.query(
      `INSERT INTO sse_tickets (ticket_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '1 minute')`,
      [hashOneTimeToken(ticket), req.user!.id],
    );
    res.status(201).json({ ok: true, ticket, expiresInSeconds: 60 });
  }),
);

router.get(
  "/stream",
  asyncHandler(async (req, res) => {
    const parsedTicket = z.string().min(32).max(128).safeParse(req.query.ticket);
    if (!parsedTicket.success) {
      throw new HttpError(401, "A valid SSE ticket is required");
    }

    const ticketResult = await pool.query<{ user_id: string }>(
      `UPDATE sse_tickets
       SET consumed_at = NOW()
       WHERE ticket_hash = $1 AND consumed_at IS NULL AND expires_at > NOW()
       RETURNING user_id`,
      [hashOneTimeToken(parsedTicket.data)],
    );
    if (ticketResult.rowCount !== 1) {
      throw new HttpError(401, "SSE ticket is invalid, expired, or already used");
    }

    const userResult = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND is_disabled = FALSE",
      [ticketResult.rows[0]!.user_id],
    );
    if (userResult.rowCount !== 1) {
      throw new HttpError(401, "This account cannot open an activity stream");
    }

    const client = await pool.connect();
    try {
      await client.query("LISTEN activity_new");
      res.status(200);
      res.set({
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      res.write("retry: 5000\n\n");

      const onNotification = (message: { channel?: string; payload?: string }) => {
        if (message.channel !== "activity_new" || !message.payload) {
          return;
        }
        void writeActivityEvent(res, message.payload);
      };
      client.on("notification", onNotification);

      const heartbeat = setInterval(() => {
        res.write(": ping\n\n");
      }, 25_000);

      const close = () => {
        if (closed) {
          return;
        }
        closed = true;
        clearInterval(heartbeat);
        client.removeListener("notification", onNotification);
        client.release();
      };
      let closed = false;
      res.on("close", close);
      res.on("error", close);
    } catch (error) {
      client.release();
      throw error;
    }
  }),
);

async function writeActivityEvent(
  res: Response,
  activityId: string,
): Promise<void> {
  try {
    const result = await pool.query(
      `SELECT a.id, a.action, a.file_id AS "fileId", a.target_user_id AS "targetUserId",
              a.exam, a.subject, a.question_count AS "questionCount",
              a.created_at AS "createdAt", actor.display_name AS "actorName",
              target.display_name AS "targetUserName"
       FROM activity_logs a
       LEFT JOIN users actor ON actor.id = a.actor_id
       LEFT JOIN users target ON target.id = a.target_user_id
       WHERE a.id = $1`,
      [activityId],
    );
    const activity = result.rows[0];
    if (activity) {
      res.write(`id: ${activity.id}\nevent: activity:new\ndata: ${JSON.stringify(activity)}\n\n`);
    }
  } catch (error) {
    console.error("Could not load activity for SSE notification", error);
  }
}

export default router;
