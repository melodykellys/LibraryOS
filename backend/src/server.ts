import { mkdir } from "node:fs/promises";
import app from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";

await mkdir(config.UPLOAD_DIR, { recursive: true });

const server = app.listen(config.PORT, "0.0.0.0", () => {
  console.log(`StudyOS Library backend listening on port ${config.PORT}`);
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down`);

  server.close(async (error) => {
    if (error) {
      console.error("HTTP server shutdown failed", error);
      process.exitCode = 1;
    }
    await pool.end();
    process.exit();
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
