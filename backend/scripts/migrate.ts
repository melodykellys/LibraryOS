import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../src/db.js";

const migrationsDirectory = fileURLToPath(new URL("../migrations/", import.meta.url));

try {
  const database = await pool.query<{ current_database: string }>(
    "SELECT current_database()",
  );
  const databaseName = database.rows[0]?.current_database;
  if (databaseName !== "studyos_library") {
    throw new Error(
      `Refusing to run migrations on database "${databaseName ?? "unknown"}"; expected "studyos_library"`,
    );
  }

  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       name TEXT PRIMARY KEY,
       applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()       
     )`,
  );
  const migrationNames = (await readdir(migrationsDirectory))
    .filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name))
    .sort();

  for (const name of migrationNames) {
    const alreadyApplied = await pool.query(
      "SELECT 1 FROM schema_migrations WHERE name = $1",
      [name],
    );
    if (alreadyApplied.rowCount) {
      console.log(`Skipping ${name}`);
      continue;
    }

    const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`Applied ${name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}
