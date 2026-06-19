import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { BACKEND_URL, UPSTREAM_BASE_URL } from "../../helpers/config";

async function seedUpstream(): Promise<string> {
  const res = await fetch(`${BACKEND_URL}/api/admin/upstreams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "E2E Upstream for Instance",
      protocol: "openai",
      base_url: UPSTREAM_BASE_URL,
      api_key: "sk-test",
    }),
  });
  const body = await res.json();
  return body.id;
}

async function seedInstance(upstreamId: string, name: string): Promise<void> {
  await fetch(`${BACKEND_URL}/api/admin/instances`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      upstream_id: upstreamId,
      auth_mode: "passthrough",
    }),
  });
}

test.describe("Instance Page UI", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  test("[E2E-INST-page-load] page renders with table and create button", async ({ page }) => {
    await page.goto("/instances");
    await page.waitForSelector(".ant-table");
    await expect(page.getByText("网关实例").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "创建网关实例" })).toBeVisible();
  });

  test("[E2E-INST-create-instance] create instance with upstream selection", async ({ page }) => {
    await seedUpstream();
    await page.goto("/instances");
    await page.waitForSelector(".ant-table");

    await page.getByRole("button", { name: "创建网关实例" }).click();
    await page.waitForSelector(".ant-modal");

    await page.locator("#name").fill("UI Test Instance");

    await page.locator(".ant-modal .ant-select").first().click();
    await page.waitForSelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await page.locator(".ant-select-item-option").first().click();
    await page.waitForSelector(".ant-select-dropdown", { state: "hidden" }).catch(() => {});

    await page.locator(".ant-modal .ant-select").nth(1).click();
    await page.waitForSelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await page.locator(".ant-select-item-option").filter({ hasText: "passthrough" }).click();
    await page.waitForSelector(".ant-select-dropdown", { state: "hidden" }).catch(() => {});

    await page.getByRole("button", { name: "确 定" }).click();

    // Wait for success toast
    await expect(page.getByText("创建成功")).toBeVisible({ timeout: 5000 });

    await page.keyboard.press("Escape");
    await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});
    await page.reload();
    await page.waitForSelector(".ant-table");

    await expect(page.getByText("UI Test Instance")).toBeVisible({ timeout: 5000 });
  });

  test("[E2E-INST-copy-baseurl] copy path button is visible and clickable", async ({ page }) => {
    const upstreamId = await seedUpstream();
    await seedInstance(upstreamId, "Copy Test Instance");
    await page.goto("/instances");
    await page.waitForSelector(".ant-table-row");

    // First button in row is the copy icon (no text, just icon)
    const copyBtn = page.locator(".ant-table-row").first().locator("button").first();
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    // Clipboard may not work in headless mode, but a toast message should appear
    // (either "已复制地址" on success or "复制失败，请手动复制" on error)
    await expect(page.locator(".ant-message-notice")).toBeVisible({ timeout: 5000 });
  });

  test("[E2E-INST-edit-instance] edit instance via modal form", async ({ page }) => {
    const upstreamId = await seedUpstream();
    await seedInstance(upstreamId, "Edit Instance");
    await page.goto("/instances");
    await page.waitForSelector(".ant-table-row");

    await page.locator(".ant-table-row").first().getByText("编辑").click();
    await page.waitForSelector(".ant-modal");

    await page.locator("#name").clear();
    await page.locator("#name").fill("Edited Instance");

    await page.getByRole("button", { name: "确 定" }).click();
    await expect(page.getByText("更新成功")).toBeVisible({ timeout: 5000 });

    await page.keyboard.press("Escape");
    await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});
    await page.reload();
    await page.waitForSelector(".ant-table");

    await expect(page.getByText("Edited Instance")).toBeVisible({ timeout: 5000 });
  });

  test("[E2E-INST-delete-instance] delete instance with popconfirm", async ({ page }) => {
    const upstreamId = await seedUpstream();
    await seedInstance(upstreamId, "Delete Instance");
    await page.goto("/instances");
    await page.waitForSelector(".ant-table-row");
    await expect(page.getByText("Delete Instance")).toBeVisible();

    await page.locator(".ant-table-row").first().getByText("删除").click();
    await page.waitForSelector(".ant-popconfirm");
    await page.locator(".ant-popconfirm .ant-btn-primary").click();

    await expect(page.getByText("删除成功")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("Delete Instance")).not.toBeVisible({ timeout: 5000 });
  });

  test("[E2E-INST-form-validation] submitting without selecting upstream shows validation error", async ({ page }) => {
    await page.goto("/instances");
    await page.waitForSelector(".ant-table");

    await page.getByRole("button", { name: "创建网关实例" }).click();
    await page.waitForSelector(".ant-modal");

    await page.locator("#name").fill("No Upstream Instance");

    // Submit without selecting upstream — should trigger backend 400
    await page.getByRole("button", { name: "确 定" }).click();

    // Should show an error message (toast or inline validation)
    await expect(page.locator(".ant-message-notice").or(page.locator(".ant-form-item-explain-error"))).toBeVisible({ timeout: 5000 });
  });
});
