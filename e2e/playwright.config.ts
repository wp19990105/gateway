import { defineConfig } from "@playwright/test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Auto-load .env for local debugging (Docker uses compose env vars instead)
const __dirname = dirname(fileURLToPath(import.meta.url));
try { process.loadEnvFile(resolve(__dirname, ".env")); } catch { /* optional */ }

const chromeArgs =
  process.env.CHROME_NO_SANDBOX === "true"
    ? ["--no-sandbox", "--disable-setuid-sandbox"]
    : undefined;

export default defineConfig({
  testDir: "./tests",
  timeout: 30000,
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
