import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";

const BACKEND = process.env.API_BASE_URL || "http://backend:8000";

async function fetchInstancePathPrefix(): Promise<string> {
  const res = await fetch(`${BACKEND}/api/admin/instances`);
  const body = await res.json();
  return body[0]?.pathPrefix ?? "";
}

test.describe("End-to-end business flow", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  test("[E2E-FLOW-full-business-flow] full flow: create upstream → create instance → proxy request → view log", async ({
    page,
  }) => {
    // ============================
    // 1. 在上游管理页创建上游 LLM
    // ============================
    await page.goto("/upstreams");
    await page.waitForSelector(".ant-table");

    // 打开创建弹窗
    await page.getByRole("button", { name: "添加上游 LLM" }).click();
    await page.waitForSelector(".ant-modal");

    // 填写表单
    await page.locator("#name").fill("E2E Flow Upstream");
    await page.locator(".ant-select").click();
    await page.waitForSelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await page.locator(".ant-select-item-option").filter({ hasText: "OpenAI" }).click();
    await page.locator("#base_url").fill("http://mock-upstream:8090");
    await page.locator("#api_key").fill("sk-e2e-flow");

    // 提交
    await page.getByRole("button", { name: "确 定" }).click();
    await expect(page.getByText("创建成功")).toBeVisible({ timeout: 5000 });

    // 关闭弹窗
    await page.keyboard.press("Escape");
    await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});

    // 确认表格中出现新上游
    await page.reload();
    await page.waitForSelector(".ant-table");
    await expect(page.getByText("E2E Flow Upstream")).toBeVisible({ timeout: 5000 });

    // ============================
    // 2. 在实例管理页创建网关实例
    // ============================
    await page.goto("/instances");
    await page.waitForSelector(".ant-table");

    // 打开创建弹窗
    await page.getByRole("button", { name: "创建网关实例" }).click();
    await page.waitForSelector(".ant-modal");

    // 填写实例名
    await page.locator("#name").fill("E2E Flow Instance");

    // 选择上游
    await page.locator(".ant-modal .ant-select").first().click();
    await page.waitForSelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await page.locator(".ant-select-item-option").first().click();
    await page.waitForSelector(".ant-select-dropdown", { state: "hidden" }).catch(() => {});

    // 选择认证模式
    await page.locator(".ant-modal .ant-select").nth(1).click();
    await page.waitForSelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await page.locator(".ant-select-item-option").filter({ hasText: "passthrough" }).click();
    await page.waitForSelector(".ant-select-dropdown", { state: "hidden" }).catch(() => {});

    // 提交
    await page.getByRole("button", { name: "确 定" }).click();
    await expect(page.getByText("创建成功")).toBeVisible({ timeout: 5000 });

    // 关闭弹窗并刷新
    await page.keyboard.press("Escape");
    await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});
    await page.reload();
    await page.waitForSelector(".ant-table");
    await expect(page.getByText("E2E Flow Instance")).toBeVisible({ timeout: 5000 });

    // ============================
    // 3. 通过网关实例发起代理请求
    // ============================
    const pathPrefix = await fetchInstancePathPrefix();
    expect(pathPrefix).toBeTruthy();

    const proxyUrl = `${BACKEND}/gateway/${pathPrefix}/chat/completions`;
    const proxyRes = await fetch(proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4",
        messages: [{ role: "user", content: "e2e-flow-test" }],
      }),
    });
    expect(proxyRes.status).toBe(200);

    // ============================
    // 4. 在日志审计页确认请求已记录
    // ============================
    // 等待 ClickHouse 写入（异步，最多等 3s）
    let logFound = false;
    for (let i = 0; i < 15; i++) {
      const res = await fetch(`${BACKEND}/api/admin/logs?page=1&page_size=10`);
      const body = await res.json();
      if (body.total > 0) {
        logFound = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(logFound).toBe(true);

    // UI 页面确认
    await page.goto("/logs");
    await page.waitForSelector(".ant-table");

    const rowCount = await page.locator(".ant-table-row").count();
    expect(rowCount).toBeGreaterThanOrEqual(1);

    // 确认日志记录了正确的实例名
    await expect(page.getByText("E2E Flow Instance")).toBeVisible({ timeout: 5000 });
  });
});
