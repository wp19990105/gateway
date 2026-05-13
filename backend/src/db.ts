import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { DATABASE_URL } from "./config.js";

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
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS upstream_llm (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR NOT NULL,
        protocol VARCHAR(20) NOT NULL,
        base_url VARCHAR NOT NULL,
        api_key VARCHAR NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS gateway_instance (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR NOT NULL,
        upstream_id UUID NOT NULL REFERENCES upstream_llm(id) ON DELETE CASCADE,
        auth_mode VARCHAR(20) NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT true,
        path_prefix VARCHAR UNIQUE NOT NULL DEFAULT gen_random_uuid()::text,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    // 修复旧表缺少的默认值（由旧版 Python SQLAlchemy 建表产生）
    await client.query(`
      ALTER TABLE upstream_llm
        ALTER COLUMN id SET DEFAULT gen_random_uuid(),
        ALTER COLUMN created_at SET DEFAULT now(),
        ALTER COLUMN updated_at SET DEFAULT now()
    `);
    await client.query(`
      ALTER TABLE gateway_instance
        ALTER COLUMN id SET DEFAULT gen_random_uuid(),
        ALTER COLUMN enabled SET DEFAULT true,
        ALTER COLUMN path_prefix SET DEFAULT gen_random_uuid(),
        ALTER COLUMN created_at SET DEFAULT now(),
        ALTER COLUMN updated_at SET DEFAULT now()
    `);
  } finally {
    client.release();
  }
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
