import { createClient, type ClickHouseClient } from "@clickhouse/client";
import settings from "./config.js";

let client: ClickHouseClient | null = null;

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

  await client.command({
    query: `
      CREATE TABLE IF NOT EXISTS request_log (
        timestamp DateTime64(3),
        instance_id String,
        instance_name String,
        upstream_name String,
        method String,
        path String,
        request_body String,
        response_body String,
        status_code UInt16,
        latency_ms UInt32,
        client_ip String,
        error_msg String,
        request_headers String,
        caller_request_headers String,
        response_headers String,
        caller_request_line String,
        upstream_request_line String,
        upstream_response_line String,
        caller_response_line String
      ) ENGINE = MergeTree()
      ORDER BY (timestamp, instance_id)
    `,
  });

  await client.command({
    query: `ALTER TABLE request_log ADD COLUMN IF NOT EXISTS caller_request_headers String`,
  });
  await client.command({
    query: `ALTER TABLE request_log ADD COLUMN IF NOT EXISTS caller_request_line String`,
  });
  await client.command({
    query: `ALTER TABLE request_log ADD COLUMN IF NOT EXISTS upstream_request_line String`,
  });
  await client.command({
    query: `ALTER TABLE request_log ADD COLUMN IF NOT EXISTS upstream_response_line String`,
  });
  await client.command({
    query: `ALTER TABLE request_log ADD COLUMN IF NOT EXISTS caller_response_line String`,
  });
  await client.command({
    query: `ALTER TABLE request_log ADD COLUMN IF NOT EXISTS instance_name String`,
  });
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
      SELECT
        formatDateTime(ts, '%FT%T.%fZ') as timestamp,
        instance_id,
        instance_name,
        upstream_name,
        method,
        path,
        request_body,
        response_body,
        status_code,
        latency_ms,
        client_ip,
        error_msg,
        request_headers,
        caller_request_headers,
        response_headers,
        caller_request_line,
        upstream_request_line,
        upstream_response_line,
        caller_response_line
      FROM (
        SELECT
          timestamp as ts,
          instance_id,
          instance_name,
          upstream_name,
          method,
          path,
          request_body,
          response_body,
          status_code,
          latency_ms,
          client_ip,
          error_msg,
          request_headers,
          caller_request_headers,
          response_headers,
          caller_request_line,
          upstream_request_line,
          upstream_response_line,
          caller_response_line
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
