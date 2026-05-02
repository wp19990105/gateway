import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { DATABASE_URL } from "./config.js";

const pool = new pg.Pool({ connectionString: DATABASE_URL });

export const db = drizzle({ client: pool });

export async function initDB(): Promise<void> {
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
        enabled BOOLEAN DEFAULT true,
        path_prefix VARCHAR UNIQUE DEFAULT gen_random_uuid()::text,
        created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `);
  } finally {
    client.release();
  }
}

export async function closeDB(): Promise<void> {
  await pool.end();
}
