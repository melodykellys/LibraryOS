import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { Router, type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { asyncHandler } from "../async-handler.js";
import { requireAuth } from "../auth/middleware.js";
import { config } from "../config.js";
import { inTransaction, pool } from "../db.js";
import { HttpError } from "../errors.js";
import { parseQuestionJson, validateQuestionFile } from "../validation/questions.js";

const router = Router();
const uploadDirectory = path.resolve(config.UPLOAD_DIR);
const incomingDirectory = path.join(uploadDirectory, ".incoming");
const MAX_PDF_SIZE = 20 * 1024 * 1024;
const MAX_JSON_SIZE = 10 * 1024 * 1024;
const allowedExams = ["NECO", "WAEC", "JAMB", "BECE"] as const;
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? "unknown",
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      void mkdir(incomingDirectory, { recursive: true })
        .then(() => callback(null, incomingDirectory))
        .catch((error: unknown) => callback(error as Error, incomingDirectory));
    },
    filename: (_req, _file, callback) => callback(null, randomUUID()),
  }),
  limits: { fileSize: MAX_PDF_SIZE, files: 1, fields: 3, fieldSize: 1024 },
});

router.get(
  "/counts",
  requireAuth,
  asyncHandler(async (_req, res) => {
    const result = await pool.query<{ exam: string; type: "json" | "pdf"; count: string }>(
      `SELECT exam, type, COUNT(*)::text AS count
       FROM files
       WHERE status = 'active'
       GROUP BY exam, type`,
    );
    const counts: Record<(typeof allowedExams)[number], number> = {
      NECO: 0,
      WAEC: 0,
      JAMB: 0,
      BECE: 0,
    };
    const byType: Record<(typeof allowedExams)[number], { json: number; pdf: number }> = {
      NECO: { json: 0, pdf: 0 },
      WAEC: { json: 0, pdf: 0 },
      JAMB: { json: 0, pdf: 0 },
      BECE: { json: 0, pdf: 0 },
    };
    for (const row of result.rows) {
      if (allowedExams.includes(row.exam as (typeof allowedExams)[number])) {
        const key = row.exam as (typeof allowedExams)[number];
        const value = Number(row.count);
        counts[key] += value;
        byType[key][row.type] = value;
      }
    }
    res.json({ ok: true, counts, byType });
  }),
);

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const exam = req.query.exam;
    const type = req.query.type;
    const status = req.query.status ?? "active";
    const limit = parseBoundedInteger(req.query.limit, 100, 1, 100);
    const offset = parseBoundedInteger(req.query.offset, 0, 0, 1_000_000);

    if (exam !== undefined && (typeof exam !== "string" || !allowedExams.includes(exam as never))) {
      throw new HttpError(400, "Invalid exam filter");
    }
    if (type !== undefined && type !== "json" && type !== "pdf") {
      throw new HttpError(400, "Invalid file type filter");
    }
    if (status !== "active" && status !== "deleted") {
      throw new HttpError(400, "Invalid status filter");
    }
    if (status === "deleted" && req.user!.role !== "admin") {
      throw new HttpError(403, "Admin access required to view deleted files");
    }

    const result = await pool.query(
      `SELECT f.id, f.exam, f.type, f.subject, f.file_name AS "fileName",
              f.uploader_id AS "uploaderId", u.display_name AS "uploader",
              f.size_bytes::double precision AS "sizeBytes", f.question_count AS "questionCount",
              f.status, f.verified, f.uploaded_at AS "uploadedAt"
       FROM files f
       JOIN users u ON u.id = f.uploader_id
       WHERE f.status = $1
         AND ($2::text IS NULL OR f.exam = $2)
         AND ($3::text IS NULL OR f.type = $3)
         AND ($4::text IS NULL OR f.subject ILIKE '%' || $4 || '%')
       ORDER BY f.uploaded_at DESC, f.id DESC
       LIMIT $5 OFFSET $6`,
      [
        status,
        typeof exam === "string" ? exam : null,
        typeof type === "string" ? type : null,
        typeof req.query.subject === "string" ? req.query.subject.slice(0, 120) : null,
        limit,
        offset,
      ],
    );

    res.json({ ok: true, files: result.rows, limit, offset });
  }),
);

router.post(
  "/upload",
  requireAuth,
  uploadLimiter,
  upload.single("file"),
  asyncHandler(async (req, res) => {
    const stagedPath = req.file?.path;
    let storedPath: string | undefined;

    try {
      if (!req.file) {
        throw new HttpError(400, "A file is required");
      }

      const exam = z.enum(allowedExams).safeParse(req.body.exam);
      const subject = z.string().trim().min(1).max(120).safeParse(req.body.subject);
      if (!exam.success || !subject.success) {
        throw new HttpError(400, "A valid exam and subject are required");
      }

      const originalName = sanitizeFileName(req.file.originalname);
      const extension = path.extname(originalName).toLowerCase();
      const type = extension === ".json" ? "json" : extension === ".pdf" ? "pdf" : null;
      if (!type) {
        throw new HttpError(400, "Only .json and .pdf files are allowed");
      }

      const expectedMimes =
        type === "json" ? ["application/json", "text/json"] : ["application/pdf"];
      if (!expectedMimes.includes(req.file.mimetype.toLowerCase())) {
        throw new HttpError(400, "File extension and MIME type do not match");
      }
      if (type === "json" && req.file.size > MAX_JSON_SIZE) {
        throw new HttpError(413, "JSON files must not exceed 10 MB");
      }

      const content = await readFile(stagedPath!);
      let questionCount: number | null = null;
      if (type === "pdf") {
        if (content.length < 5 || content.subarray(0, 5).toString("ascii") !== "%PDF-") {
          throw new HttpError(400, "File content is not a valid PDF");
        }
      } else {
        let parsed: unknown;
        try {
          parsed = parseQuestionJson(content);
        } catch {
          throw new HttpError(400, "JSON file is not valid UTF-8 JSON");
        }
        const validation = validateQuestionFile(parsed, subject.data);
        if (!validation.ok) {
          throw new HttpError(422, validation.failure.error, {
            ...(validation.failure.invalidQuestions
              ? { invalidQuestions: validation.failure.invalidQuestions }
              : {}),
            ...(validation.failure.duplicates
              ? { duplicates: validation.failure.duplicates }
              : {}),
          });
        }
        questionCount = validation.value.questionCount;
      }

      const id = randomUUID();
      const activityId = randomUUID();
      const storageKey = `${id}.${type}`;
      await mkdir(uploadDirectory, { recursive: true });
      storedPath = path.join(uploadDirectory, storageKey);
      await rename(stagedPath!, storedPath);

      try {
        await inTransaction(async (client) => {
          await client.query(
            `INSERT INTO files
             (id, exam, type, subject, file_name, storage_key, uploader_id, size_bytes, question_count)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              id,
              exam.data,
              type,
              subject.data,
              originalName,
              storageKey,
              req.user!.id,
              content.length,
              questionCount,
            ],
          );
          await client.query(
            `INSERT INTO activity_logs
             (id, actor_id, action, file_id, exam, subject, question_count)
             VALUES ($1, $2, 'added', $3, $4, $5, $6)`,
            [activityId, req.user!.id, id, exam.data, subject.data, questionCount],
          );
          await client.query("SELECT pg_notify('activity_new', $1)", [activityId]);
        });
      } catch (error) {
        await rm(storedPath, { force: true });
        storedPath = undefined;
        throw error;
      }

      res.status(201).json({
        ok: true,
        file: {
          id,
          exam: exam.data,
          type,
          subject: subject.data,
          fileName: originalName,
          sizeBytes: content.length,
          questionCount,
          status: "active",
          verified: false,
        },
      });
    } finally {
      if (stagedPath) {
        await rm(stagedPath, { force: true });
      }
    }
  }),
);

router.get(
  "/:id/download",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) {
      throw new HttpError(400, "Invalid file ID");
    }

    const result = await pool.query<{
      storage_key: string;
      file_name: string;
      type: "json" | "pdf";
    }>(
      "SELECT storage_key, file_name, type FROM files WHERE id = $1 AND status = 'active'",
      [id.data],
    );
    const file = result.rows[0];
    if (!file) {
      throw new HttpError(404, "File not found");
    }

    const absolutePath = path.resolve(uploadDirectory, file.storage_key);
    if (!absolutePath.startsWith(`${uploadDirectory}${path.sep}`)) {
      throw new HttpError(500, "Invalid stored file path");
    }

    const asciiName = file.file_name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
    const encodedName = encodeURIComponent(file.file_name).replace(/[!'()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    res.setHeader("Content-Type", file.type === "pdf" ? "application/pdf" : "application/json");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");

    const stream = createReadStream(absolutePath);
    stream.on("error", (error) => {
      if (!res.headersSent) {
        res.status(404).json({ ok: false, error: "Stored file is unavailable" });
      } else {
        res.destroy(error);
      }
    });
    stream.pipe(res);
  }),
);

function parseBoundedInteger(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new HttpError(400, "Invalid pagination parameter");
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new HttpError(400, "Pagination parameter is out of range");
  }
  return parsed;
}

function sanitizeFileName(input: string): string {
  const normalized = input.normalize("NFKC").replace(/[\\/]/g, "");
  const leafName = path.basename(normalized);
  const safeName = leafName
    .replace(/[^\p{L}\p{N}._ -]/gu, "_")
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 160);
  if (!safeName) {
    throw new HttpError(400, "Invalid filename");
  }
  return safeName;
}

export function uploadErrorHandler(
  error: unknown,
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    next(new HttpError(413, "Files must not exceed the 20 MB upload limit"));
    return;
  }
  if (error instanceof multer.MulterError) {
    next(new HttpError(400, "Invalid multipart upload"));
    return;
  }
  next(error);
}

export default router;
