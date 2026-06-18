import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";

const BACKEND = process.env.API_BASE_URL || "http://backend:8000";

async function createUpstreamViaApi(data: Record<string, unknown>) {
  const res = await fetch(`${BACKEND}/api/admin/upstreams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

test.describe("Upstream Page UI", () => {
  test.beforeEach(async ({ page }) => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
    await page.goto("/upstreams");
    await page.waitForSelector(".ant-table");
  });

  test("[E2E-UPSTREAM-page-load-empty] page renders table and create button", async ({ page }) => {
    await expect(page.getByText("LLM管理").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "添加上游 LLM" })).toBeVisible();
  });

  test("[E2E-UPSTREAM-create-upstream] create upstream via modal form", async ({ page }) => {
    await page.getByRole("button", { name: "添加上游 LLM" }).click();
    await page.waitForSelector(".ant-modal");

    await page.locator("#name").fill("UI Test Upstream");
    await page.locator(".ant-select").click();
    await page.waitForSelector(".ant-select-dropdown");
    await page.locator(".ant-select-item-option").filter({ hasText: "OpenAI" }).click();
    await page.waitForSelector(".ant-select-dropdown", { state: "hidden" }).catch(() => {});
    await page.locator("#base_url").fill("http://mock-upstream:8090");
    await page.locator("#api_key").fill("sk-ui-test");

    await page.getByRole("button", { name: "确 定" }).click();

    // Wait for success toast
    await expect(page.getByText("创建成功")).toBeVisible({ timeout: 5000 });

    // Close modal with Escape
    await page.keyboard.press("Escape");
    await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});
    // Reload to ensure clean table state
    await page.reload();
    await page.waitForSelector(".ant-table");

    await expect(page.getByText("UI Test Upstream")).toBeVisible({ timeout: 5000 });
  });

  test("[E2E-UPSTREAM-edit-upstream] edit upstream via modal form", async ({ page }) => {
    await createUpstreamViaApi({
      name: "Edit Me",
      protocol: "openai",
      base_url: "http://example.com",
      api_key: "sk-old",
    });
    await page.reload();
    await page.waitForSelector(".ant-table-row");

    await page.locator(".ant-table-row").first().getByText("编辑").click();
    await page.waitForSelector(".ant-modal");

    await page.locator("#name").clear();
    await page.locator("#name").fill("Edited Upstream");

    await page.getByRole("button", { name: "确 定" }).click();
    await expect(page.getByText("更新成功")).toBeVisible({ timeout: 5000 });

    await page.keyboard.press("Escape");
    await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});
    await page.reload();
    await page.waitForSelector(".ant-table");

    await expect(page.getByText("Edited Upstream")).toBeVisible({ timeout: 5000 });
  });

  test("[E2E-UPSTREAM-delete-upstream] delete upstream with popconfirm", async ({ page }) => {
    await createUpstreamViaApi({
      name: "Delete Me",
      protocol: "openai",
      base_url: "http://example.com",
      api_key: "sk-del",
    });
    await page.reload();
    await page.waitForSelector(".ant-table-row");
    await expect(page.getByText("Delete Me")).toBeVisible();

    await page.locator(".ant-table-row").first().getByText("删除").click();
    await page.waitForSelector(".ant-popconfirm");
    await page.locator(".ant-popconfirm .ant-btn-primary").click();

    await expect(page.getByText("删除成功")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("Delete Me")).not.toBeVisible({ timeout: 5000 });
  });

  test("[E2E-UPSTREAM-form-validation] form validation shows errors for empty required fields", async ({ page }) => {
    await page.getByRole("button", { name: "添加上游 LLM" }).click();
    await page.waitForSelector(".ant-modal");

    await page.getByRole("button", { name: "确 定" }).click();

    await expect(page.locator(".ant-form-item-explain-error").first()).toBeVisible({ timeout: 5000 });
  });

  test("[E2E-UPSTREAM-apikey-mask] API Key is masked in table", async ({ page }) => {
    await createUpstreamViaApi({
      name: "Key Mask Test",
      protocol: "openai",
      base_url: "http://example.com",
      api_key: "sk-secret-key-12345",
    });
    await page.reload();
    await page.waitForSelector(".ant-table-row");

    await expect(page.getByText("Key Mask Test")).toBeVisible();
    await expect(page.getByText("sk-secret-key-12345")).not.toBeVisible();
  });
});
