import express, { type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { config } from "./config.js";
import { pool } from "./db.js";
import { HttpError } from "./errors.js";
import activityRouter from "./routes/activity.js";
import adminRouter from "./routes/admin.js";
import authRouter from "./routes/auth.js";
import filesRouter, { uploadErrorHandler } from "./routes/files.js";

const app = express();
const frontendOrigin = new URL(config.FRONTEND_URL).origin;
app.set("trust proxy", 1);
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin: frontendOrigin,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  }),
);
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, service: "studyos-library-backend" });
});

app.get("/readyz", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, database: "connected" });
  } catch (error) {
    next(error);
  }
});

app.use("/auth", authLimiter, authRouter);
app.use("/api/files", filesRouter);
app.use("/api/activity", activityRouter);
app.use("/api/admin", adminRouter);

app.use(uploadErrorHandler);
app.use((_req, _res, next) => {
  next(new HttpError(404, "Route not found"));
});

const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({
      ok: false,
      error: error.message,
      ...(error.details ?? {}),
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    res.status(400).json({ ok: false, error: "Request body contains invalid JSON" });
    return;
  }

  console.error("Unhandled backend request error", error);
  res.status(500).json({ ok: false, error: "Internal server error" });
};

app.use(errorHandler);

export default app;
