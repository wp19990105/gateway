import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    fileParallelism: false,
    env: {
      POSTGRES_HOST: "localhost",
      POSTGRES_PORT: "5433",
      POSTGRES_DB: "gateway_test",
      POSTGRES_USER: "test",
      POSTGRES_PASSWORD: "test",
      CLICKHOUSE_HOST: "localhost",
      CLICKHOUSE_PORT: "8124",
      CLICKHOUSE_DB: "gateway_test",
      CLICKHOUSE_USER: "test",
      CLICKHOUSE_PASSWORD: "test",
    },
    setupFiles: ["./__tests__/setup.ts"],
    teardownTimeout: 10000,
  },
});
