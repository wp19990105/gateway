function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const BACKEND_URL = requireEnv("API_BASE_URL");
export const MOCK_UPSTREAM_URL = requireEnv("MOCK_UPSTREAM_URL");

export const PG_HOST = requireEnv("POSTGRES_HOST");
export const PG_PORT = parseInt(requireEnv("POSTGRES_PORT"), 10);
export const PG_USER = requireEnv("POSTGRES_USER");
export const PG_PASSWORD = requireEnv("POSTGRES_PASSWORD");
export const PG_DB = requireEnv("POSTGRES_DB");

export const CH_HOST = requireEnv("CLICKHOUSE_HOST");
export const CH_PORT = requireEnv("CLICKHOUSE_PORT");
export const CH_USER = requireEnv("CLICKHOUSE_USER");
export const CH_PASSWORD = requireEnv("CLICKHOUSE_PASSWORD");
export const CH_DB = requireEnv("CLICKHOUSE_DB");

// Upstream base_url: the URL the backend uses to call mock-upstream.
// The backend always runs inside Docker, so this is always the Docker internal hostname.
export const UPSTREAM_BASE_URL = "http://mock-upstream:8090";

// ClickHouse write is asynchronous — shared polling constants
export const CH_POLL_INTERVAL_MS = 200;
export const CH_POLL_MAX_RETRIES = 15;

// Poll the admin logs API until at least minTotal entries match the query params.
export async function pollUntilLogs(
  params: string,
  minTotal = 1,
): Promise<{ total: number; items: any[]; page: number }> {
  for (let i = 0; i < CH_POLL_MAX_RETRIES; i++) {
    const res = await fetch(`${BACKEND_URL}/api/admin/logs?${params}`);
    const body = await res.json();
    if (body.total >= minTotal) return body;
    await new Promise((r) => setTimeout(r, CH_POLL_INTERVAL_MS));
  }
  const res = await fetch(`${BACKEND_URL}/api/admin/logs?${params}`);
  return res.json();
}
