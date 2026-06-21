import { defineConfig } from "@playwright/test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load root .env for shared DB credentials (same pattern as backend vitest.config.ts envDir: "..")
// In Docker, file not accessible → catch silently; docker-compose already injected all vars
try { process.loadEnvFile(resolve(__dirname, "../.env")); } catch { /* optional */ }

// Detect execution environment: Docker pre-sets POSTGRES_HOST=test-postgres via compose
const isDocker = process.env.POSTGRES_HOST === "test-postgres";

if (!isDocker) {
  // Local execution: override root .env's Docker hostnames with localhost addresses
  process.env.POSTGRES_HOST = "localhost";
  process.env.POSTGRES_PORT = "5434";
  process.env.CLICKHOUSE_HOST = "localhost";
  process.env.CLICKHOUSE_PORT = "8125";
}

// E2E-specific defaults (Docker overrides via compose; local ||= picks these up)
process.env.API_BASE_URL ||= "http://localhost:8001";
process.env.UI_BASE_URL ||= "http://localhost:8080";
process.env.MOCK_UPSTREAM_URL ||= "http://localhost:8090";
process.env.CHROME_NO_SANDBOX ||= "true";

const chromeArgs =
  process.env.CHROME_NO_SANDBOX === "true"
    ? ["--no-sandbox", "--disable-setuid-sandbox"]
    : undefined;

export default defineConfig({
  testDir: "./tests",
  timeout: 30000,
  reporter: [["list"], ["html", { outputFolder: "playwright-report" }]],
  outputDir: "test-results",
  expect: { timeout: 10000 },
  workers: 1,
  globalSetup: "./helpers/global-setup.ts",
  globalTeardown: "./helpers/global-teardown.ts",

  projects: [
    {
      name: "api",
      testDir: "./tests/api",
      use: {
        baseURL: process.env.API_BASE_URL,
      },
    },
    {
      name: "ui",
      testDir: "./tests/ui",
      use: {
        baseURL: process.env.UI_BASE_URL,
        browserName: "chromium",
        ...(chromeArgs ? { launchOptions: { args: chromeArgs } } : {}),
      },
    },
  ],
});
