import { defineConfig } from "@playwright/test";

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
        baseURL: process.env.API_BASE_URL || "http://backend:8000",
      },
    },
    {
      name: "ui",
      testDir: "./tests/ui",
      use: {
        baseURL: process.env.UI_BASE_URL || "http://frontend:80",
        browserName: "chromium",
        launchOptions: {
          args: ["--no-sandbox", "--disable-setuid-sandbox"],
        },
      },
    },
  ],
});
