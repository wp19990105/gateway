import pg from "pg";
import { createClient } from "@clickhouse/client";

const { Client: PgClient } = pg;

function getPgClient() {
  return new PgClient({
    host: process.env.POSTGRES_HOST || "test-postgres",
    port: parseInt(process.env.POSTGRES_PORT || "5432", 10),
    user: process.env.POSTGRES_USER || "test",
    password: process.env.POSTGRES_PASSWORD || "test",
    database: process.env.POSTGRES_DB || "gateway_test",
    connectionTimeoutMillis: 5000,
  });
}

function getChClient() {
  return createClient({
    host: `http://${process.env.CLICKHOUSE_HOST || "test-clickhouse"}:${process.env.CLICKHOUSE_PORT || "8123"}`,
    username: process.env.CLICKHOUSE_USER || "test",
    password: process.env.CLICKHOUSE_PASSWORD || "test",
    database: process.env.CLICKHOUSE_DB || "gateway_test",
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

    // ClickHouse TRUNCATE is asynchronous — wait for it
    await ch.command({ query: "TRUNCATE TABLE request_log" });
    // Wait until count reaches 0
    let count = 1;
    while (count > 0) {
      const res = await ch.query({
        query: "SELECT count() AS c FROM request_log",
        format: "JSONEachRow",
      });
      const rows = await res.json<{ c: string }>();
      count = parseInt(rows[0]?.c || "0", 10);
      if (count > 0) {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
  } finally {
    await pg.end();
    await ch.close();
  }
}

export async function clearMockUpstreamRequests(): Promise<void> {
  const baseUrl =
    process.env.MOCK_UPSTREAM_URL || "http://mock-upstream:8090";
  await fetch(`${baseUrl}/__control/requests`, { method: "DELETE" });
}

export async function resetMockRules(): Promise<void> {
  const baseUrl =
    process.env.MOCK_UPSTREAM_URL || "http://mock-upstream:8090";
  await fetch(`${baseUrl}/api/config/rules`, { method: "DELETE" });
}
