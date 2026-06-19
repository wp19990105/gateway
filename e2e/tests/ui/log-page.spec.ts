import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { BACKEND_URL, UPSTREAM_BASE_URL, pollUntilLogs } from "../../helpers/config";

test.describe("Log Page UI", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  async function seedLogData(): Promise<void> {
    const upRes = await fetch(`${BACKEND_URL}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Log Upstream",
        protocol: "openai",
        base_url: UPSTREAM_BASE_URL,
        api_key: "sk-test",
      }),
    });
    const upstream = await upRes.json();

    const instRes = await fetch(`${BACKEND_URL}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Log Instance",
        upstream_id: upstream.id,
        auth_mode: "passthrough",
      }),
    });
    const instance = await instRes.json();

    await fetch(
      `${BACKEND_URL}/gateway/${instance.pathPrefix}/chat/completions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-4", messages: [{ role: "user", content: "ui-test" }] }),
      },
    );

    // Wait for ClickHouse
    await pollUntilLogs("page=1&page_size=10");
  }

  async function seedInstanceForDropdown(): Promise<void> {
    const upRes = await fetch(`${BACKEND_URL}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Log Instance Upstream",
        protocol: "openai",
        base_url: UPSTREAM_BASE_URL,
        api_key: "sk-test",
      }),
    });
    const upstream = await upRes.json();

    await fetch(`${BACKEND_URL}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Log Filter Instance",
        upstream_id: upstream.id,
        auth_mode: "passthrough",
      }),
    });
  }

  test("[E2E-LOG-page-load-controls] page renders with filter controls", async ({ page }) => {
    await page.goto("/logs");
    await page.waitForSelector(".ant-table");
    // Verify key filter controls exist
    await expect(page.locator(".ant-picker-range")).toBeVisible();
    await expect(page.locator(".ant-select").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "刷 新" })).toBeVisible();
  });

  test("[E2E-LOG-table-display] log table shows entries after proxy requests", async ({ page }) => {
    await seedLogData();
    await page.goto("/logs");
    await page.waitForSelector(".ant-table");

    const rowCount = await page.locator(".ant-table-row").count();
    expect(rowCount).toBeGreaterThanOrEqual(1);
  });

  test("[E2E-LOG-filter-status-code] status code filter is present and selectable", async ({ page }) => {
    await page.goto("/logs");
    await page.waitForSelector(".ant-table");

    // Status code select is the second .ant-select on the page (after RangePicker)
    // Actually RangePicker doesn't use .ant-select. First .ant-select is status_code
    await page.locator(".ant-select").first().click();
    await page.waitForSelector(".ant-select-dropdown");

    await expect(page.locator(".ant-select-item-option").filter({ hasText: "200" })).toBeVisible();
    await expect(page.locator(".ant-select-item-option").filter({ hasText: "502" })).toBeVisible();
  });

  test("[E2E-LOG-filter-instance-dropdown] instance dropdown is populated", async ({ page }) => {
    await seedInstanceForDropdown();
    await page.goto("/logs");
    await page.waitForSelector(".ant-table");

    // Instance select is the second .ant-select (status_code is first, instance is second)
    await page.locator(".ant-select").nth(1).click();
    await page.waitForSelector(".ant-select-dropdown");

    await expect(page.getByText("Log Filter Instance")).toBeVisible();
  });

  test("[E2E-LOG-empty-state] shows empty placeholder when no logs exist", async ({ page }) => {
    await page.goto("/logs");
    await page.waitForSelector(".ant-table");

    // Table should be empty with empty state placeholder
    const rowCount = await page.locator(".ant-table-row").count();
    expect(rowCount).toBe(0);

    // Ant Design shows empty placeholder text
    await expect(page.locator(".ant-empty, .ant-table-empty").first()).toBeVisible({ timeout: 5000 });
  });
});
