import pg from "pg";
import { createClient } from "@clickhouse/client";
import {
  PG_HOST,
  PG_PORT,
  PG_USER,
  PG_PASSWORD,
  PG_DB,
  CH_HOST,
  CH_PORT,
  CH_USER,
  CH_PASSWORD,
  CH_DB,
  MOCK_UPSTREAM_URL,
} from "./config";

const { Client: PgClient } = pg;

function getPgClient() {
  return new PgClient({
    host: PG_HOST,
    port: PG_PORT,
    user: PG_USER,
    password: PG_PASSWORD,
    database: PG_DB,
    connectionTimeoutMillis: 5000,
  });
}

function getChClient() {
  return createClient({
    url: `http://${CH_HOST}:${CH_PORT}`,
    username: CH_USER,
    password: CH_PASSWORD,
    database: CH_DB,
  });
}

export async function resetAll(): Promise<void> {
  const pg = getPgClient();
  const ch = getChClient();

  try {
    await pg.connect();
    // Delete instances first due to FK cascade, then upstreams
    await pg.query("DELETE FROM gateway_instance");
    await pg.query("DELETE FROM upstream_llm");

    await ch.command({ query: "TRUNCATE TABLE request_log SYNC" });
  } finally {
    await pg.end();
    await ch.close();
  }
}

export async function clearMockUpstreamRequests(): Promise<void> {
  await fetch(`${MOCK_UPSTREAM_URL}/__control/requests`, { method: "DELETE" });
}

export async function resetMockRules(): Promise<void> {
  await fetch(`${MOCK_UPSTREAM_URL}/api/config/rules`, { method: "DELETE" });
}
