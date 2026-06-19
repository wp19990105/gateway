import { defineConfig } from "vitest/config";

export default defineConfig({
  // 从项目根目录 .env 加载公共凭证，测试和生产共用同一套
  envDir: "..",
  test: {
    globals: true,
    environment: "node",
    fileParallelism: false,
    env: {
      POSTGRES_HOST: "localhost",
      POSTGRES_PORT: "5433",
      CLICKHOUSE_HOST: "localhost",
      CLICKHOUSE_PORT: "8124",
    },
    setupFiles: ["./__tests__/setup.ts"],
    teardownTimeout: 10000,
  },
});
