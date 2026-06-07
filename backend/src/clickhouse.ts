import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { readdirSync, readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import settings from "./config.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "..", "clickhouse_migrations");

let client: ClickHouseClient | null = null;

async function runMigrations(ch: ClickHouseClient): Promise<void> {
  // Ensure migrations tracking table exists
  await ch.command({
    query: `
      CREATE TABLE IF NOT EXISTS _clickhouse_migrations (
        name String,
        executed_at DateTime DEFAULT now()
      ) ENGINE = MergeTree()
      ORDER BY name
    `,
  });

  // Get already executed migrations
  const executedResult = await ch.query({
    query: "SELECT name FROM _clickhouse_migrations",
    format: "JSONEachRow",
  });
  const executedRows = await executedResult.json<{ name: string }>();
  const executed = new Set(executedRows.map((r) => r.name));

  // Read and sort migration files
  let files: string[];
  try {
    files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
  } catch {
    // No migrations directory or empty
    return;
  }

  for (const file of files) {
    if (executed.has(file)) continue;

    const sql = readFileSync(join(migrationsDir, file), "utf-8");
    const statements = sql
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      await ch.command({ query: stmt });
    }

    await ch.insert({
      table: "_clickhouse_migrations",
      values: [{ name: file }],
      format: "JSONEachRow",
    });

    console.log(`[clickhouse] migration applied: ${file}`);
  }
}

export async function initClickHouse(): Promise<void> {
  client = createClient({
    host: `http://${settings.clickhouseHost}:${settings.clickhousePort}`,
    username: settings.clickhouseUser,
    password: settings.clickhousePassword,
    database: settings.clickhouseDb,
  });

  await client.command({
    query: `CREATE DATABASE IF NOT EXISTS ${settings.clickhouseDb}`,
  });

  await runMigrations(client);
}

export function getClickHouseClient(): ClickHouseClient {
  if (!client) {
    throw new Error("ClickHouse client not initialized");
  }
  return client;
}

export async function closeClickHouse(): Promise<void> {
  if (client) {
    await client.close();
  }
}

export async function pingClickHouse(): Promise<boolean> {
  try {
    const ch = getClickHouseClient();
    await ch.ping();
    return true;
  } catch {
    return false;
  }
}

export function extractModelFromBody(body: string): string {
  if (!body) return "";
  try {
    return JSON.parse(body).model ?? "";
  } catch {
    return "";
  }
}

export interface LogData {
  timestamp: Date;
  instance_id: string;
  instance_name: string;
  upstream_name: string;
  method: string;
  path: string;
  request_body: string;
  response_body: string;
  status_code: number;
  latency_ms: number;
  client_ip: string;
  error_msg: string;
  request_headers: string;
  caller_request_headers: string;
  response_headers: string;
  caller_request_line: string;
  upstream_request_line: string;
  upstream_response_line: string;
  caller_response_line: string;
  request_id: string;
  upstream_id: string;
  protocol: string;
  model: string;
  stream: number;
  session_id: string;
}

export async function insertLog(logData: LogData, logger?: { error: (msg: string, err: unknown) => void }): Promise<void> {
  try {
    const ch = getClickHouseClient();
    await ch.insert({
      table: "request_log",
      values: [
        {
          timestamp: logData.timestamp.toISOString().replace("T", " ").replace("Z", ""),
          instance_id: logData.instance_id,
          instance_name: logData.instance_name,
          upstream_name: logData.upstream_name,
          method: logData.method,
          path: logData.path,
          request_body: logData.request_body,
          response_body: logData.response_body,
          status_code: logData.status_code,
          latency_ms: logData.latency_ms,
          client_ip: logData.client_ip,
          error_msg: logData.error_msg,
          request_headers: logData.request_headers,
          caller_request_headers: logData.caller_request_headers,
          response_headers: logData.response_headers,
          caller_request_line: logData.caller_request_line,
          upstream_request_line: logData.upstream_request_line,
          upstream_response_line: logData.upstream_response_line,
          caller_response_line: logData.caller_response_line,
          request_id: logData.request_id || crypto.randomUUID(),
          upstream_id: logData.upstream_id || "",
          protocol: logData.protocol || "",
          model: logData.model || extractModelFromBody(logData.request_body),
          stream: logData.stream ?? 0,
          session_id: logData.session_id || "",
        },
      ],
      format: "JSONEachRow",
    });
  } catch (err) {
    if (logger) {
      logger.error("Failed to insert log to ClickHouse", err);
    } else {
      console.error("Failed to insert log to ClickHouse:", err);
    }
  }
}

export interface LogQueryParams {
  start_time?: string;
  end_time?: string;
  status_code?: number;
  instance_id?: string;
  path_search?: string;
  page: number;
  page_size: number;
}

// Lightweight fields returned by list query — excludes large body/header/line columns
const LIST_SELECT = `
  formatDateTime(ts, '%FT%T.%fZ') as timestamp,
  request_id,
  instance_id,
  instance_name,
  upstream_id,
  upstream_name,
  protocol,
  model,
  stream,
  method,
  path,
  status_code,
  latency_ms,
  client_ip,
  error_msg
`;

const LIST_INNER = `
  timestamp as ts,
  request_id,
  instance_id,
  instance_name,
  upstream_id,
  upstream_name,
  protocol,
  model,
  stream,
  method,
  path,
  status_code,
  latency_ms,
  client_ip,
  error_msg
`;

export async function queryLogs(params: LogQueryParams) {
  const ch = getClickHouseClient();
  const conditions: string[] = [];
  const queryParams: Record<string, unknown> = {};

  if (params.start_time) {
    conditions.push("timestamp >= parseDateTime64BestEffort({start_time:String})");
    queryParams.start_time = params.start_time;
  }
  if (params.end_time) {
    conditions.push("timestamp <= parseDateTime64BestEffort({end_time:String})");
    queryParams.end_time = params.end_time;
  }
  if (params.status_code !== undefined) {
    conditions.push("status_code = {status_code:UInt16}");
    queryParams.status_code = params.status_code;
  }
  if (params.instance_id) {
    conditions.push("instance_id = {instance_id:String}");
    queryParams.instance_id = params.instance_id;
  }
  if (params.path_search) {
    conditions.push("path LIKE {path_search:String}");
    queryParams.path_search = `%${params.path_search}%`;
  }

  const whereClause = conditions.length > 0 ? conditions.join(" AND ") : "1=1";

  const countResult = await ch.query({
    query: `SELECT count() AS total FROM request_log WHERE ${whereClause}`,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  const countRows = await countResult.json<{ total: string }>();
  const total = parseInt(countRows[0]?.total || "0", 10);

  const offset = (params.page - 1) * params.page_size;
  const dataResult = await ch.query({
    query: `
      SELECT ${LIST_SELECT}
      FROM (
        SELECT ${LIST_INNER}
        FROM request_log
        WHERE ${whereClause}
        ORDER BY timestamp DESC
        LIMIT ${params.page_size} OFFSET ${offset}
      )
    `,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  const items = await dataResult.json();

  return {
    items,
    total,
    page: params.page,
    page_size: params.page_size,
  };
}

export interface InstanceStat {
  instance_id: string;
  request_count: string;
  last_request_at: string | null;
}

export async function getInstanceStats(pathPrefixes: string[]): Promise<InstanceStat[]> {
  if (pathPrefixes.length === 0) return [];

  const ch = getClickHouseClient();
  const result = await ch.query({
    query: `
      SELECT
        instance_id,
        count() AS request_count,
        formatDateTime(max(timestamp), '%FT%T.%fZ') AS last_request_at
      FROM request_log
      WHERE instance_id IN ({prefixes:Array(String)})
        AND timestamp >= now() - INTERVAL 30 DAY
      GROUP BY instance_id
    `,
    query_params: { prefixes: pathPrefixes },
    format: "JSONEachRow",
  });
  return result.json<InstanceStat>();
}

export async function queryLogById(requestId: string) {
  const ch = getClickHouseClient();
  const result = await ch.query({
    query: `
	      SELECT
	        * EXCEPT timestamp,
	        formatDateTime(timestamp, '%FT%T.%fZ') as timestamp
	      FROM request_log
	      WHERE request_id = {request_id:String}
	      LIMIT 1
	    `,
    query_params: { request_id: requestId },
    format: "JSONEachRow",
  });
  const rows = await result.json();
  return rows[0] ?? null;
}

export interface SessionSummary {
  session_id: string;
  instance_id: string;
  instance_name: string;
  request_count: number;
  first_request_at: string;
  last_request_at: string;
}

export interface SessionQueryParams {
  instance_id: string;
  page: number;
  page_size: number;
}

export async function querySessions(params: SessionQueryParams) {
  const ch = getClickHouseClient();
  const queryParams: Record<string, unknown> = {
    instance_id: params.instance_id,
  };

  const countResult = await ch.query({
    query: `
      SELECT count() AS total
      FROM (
        SELECT session_id
        FROM session_summary
        WHERE instance_id = {instance_id:String}
        GROUP BY instance_id, session_id
      )
    `,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  const countRows = await countResult.json<{ total: string }>();
  const total = parseInt(countRows[0]?.total || "0", 10);

  const offset = (params.page - 1) * params.page_size;
  const dataResult = await ch.query({
    query: `
      SELECT
        session_id,
        instance_id,
        anyMerge(instance_name) AS instance_name,
        countMerge(request_count) AS request_count,
        formatDateTime(minMerge(first_request_at), '%FT%T.%fZ') AS first_request_at,
        formatDateTime(maxMerge(last_request_at), '%FT%T.%fZ') AS last_request_at
      FROM session_summary
      WHERE instance_id = {instance_id:String}
      GROUP BY instance_id, session_id
      ORDER BY last_request_at DESC
      LIMIT ${params.page_size} OFFSET ${offset}
    `,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  const items = await dataResult.json<SessionSummary>();

  return { items, total, page: params.page, page_size: params.page_size };
}

export interface SessionRequestQueryParams {
  session_id: string;
  instance_id: string;
  page: number;
  page_size: number;
}

export async function querySessionRequests(params: SessionRequestQueryParams) {
  const ch = getClickHouseClient();
  const queryParams: Record<string, unknown> = {
    session_id: params.session_id,
    instance_id: params.instance_id,
  };

  const countResult = await ch.query({
    query: `
      SELECT count() AS total
      FROM request_log
      WHERE session_id = {session_id:String}
        AND instance_id = {instance_id:String}
    `,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  const countRows = await countResult.json<{ total: string }>();
  const total = parseInt(countRows[0]?.total || "0", 10);

  const offset = (params.page - 1) * params.page_size;
  const dataResult = await ch.query({
    query: `
      SELECT ${LIST_SELECT}
      FROM (
        SELECT ${LIST_INNER}
        FROM request_log
        WHERE session_id = {session_id:String}
          AND instance_id = {instance_id:String}
        ORDER BY timestamp ASC
        LIMIT ${params.page_size} OFFSET ${offset}
      )
    `,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  const items = await dataResult.json();

  return { items, total, page: params.page, page_size: params.page_size };
}
