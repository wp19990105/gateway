const settings = {
  postgresHost: process.env.POSTGRES_HOST || "postgres",
  postgresPort: parseInt(process.env.POSTGRES_PORT || "5432", 10),
  postgresDb: process.env.POSTGRES_DB || "llmgateway",
  postgresUser: process.env.POSTGRES_USER || "llmgateway",
  postgresPassword: process.env.POSTGRES_PASSWORD || "123456",

  clickhouseHost: process.env.CLICKHOUSE_HOST || "clickhouse",
  clickhousePort: parseInt(process.env.CLICKHOUSE_PORT || "8123", 10),
  clickhouseDb: process.env.CLICKHOUSE_DB || "default",
  clickhouseUser: process.env.CLICKHOUSE_USER || "default",
  clickhousePassword: process.env.CLICKHOUSE_PASSWORD || "123456",

  gatewayBasePath: process.env.GATEWAY_BASE_PATH || "/gateway",
  upstreamTimeoutMs: parseInt(process.env.UPSTREAM_TIMEOUT_MS || "240000", 10),
  upstreamRetryCount: parseInt(process.env.UPSTREAM_RETRY_COUNT || "2", 10),
} as const;

export const DATABASE_URL = `postgresql://${settings.postgresUser}:${settings.postgresPassword}@${settings.postgresHost}:${settings.postgresPort}/${settings.postgresDb}`;

export default settings;
