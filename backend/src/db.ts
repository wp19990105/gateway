import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { DATABASE_URL } from "./config.js";
import { fileURLToPath } from "url";
import path from "path";

const pool = new pg.Pool({ connectionString: DATABASE_URL });

export const db = drizzle({ client: pool });

export async function initDB(logger?: { error: (msg: string, err: unknown) => void }): Promise<void> {
  pool.on("error", (err) => {
    if (logger) {
      logger.error("unexpected postgres pool error", err);
    } else {
      console.error("unexpected postgres pool error:", err);
    }
  });

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const migrationsFolder = path.resolve(__dirname, "../drizzle");
  await migrate(db, { migrationsFolder });
}

export async function closeDB(): Promise<void> {
  await pool.end();
}

export async function checkDB(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
