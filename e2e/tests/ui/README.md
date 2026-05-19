# UI E2E 测试编写指南

本文档帮助新同事快速上手编写 UI 端到端测试用例。

## 测试框架

- **Playwright** — 浏览器自动化测试框架，使用 Chromium 无头模式
- **断言** — `@playwright/test` 内置的 `expect`
- **前端组件库** — Ant Design 5.x，需要特定的选择器策略

## 运行测试

```bash
# 启动所有 E2E 服务（test-postgres、test-clickhouse、mock-upstream、backend、frontend）
docker compose -f docker-compose.e2e.yml up -d

# 仅运行 UI 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 运行单个文件
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui tests/ui/upstream-page.spec.ts

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

### 配置说明 (`playwright.config.ts`)

- `workers: 1` — 单 worker 执行，避免并发干扰共享数据库和 mock-upstream
- `timeout: 30000` — 单个测试 30s 超时
- `expect.timeout: 10000` — 单个断言 10s 超时
- `baseURL` — `http://frontend:80`（容器内 nginx）
- `--no-sandbox` — Docker 容器中运行 Chromium 必需

## 文件结构

```
e2e/
├── tests/ui/
│   ├── README.md                  ← 你在这里
│   ├── upstream-page.spec.ts      # 上游 LLM 管理页测试
│   ├── instance-page.spec.ts      # 网关实例管理页测试
│   ├── log-page.spec.ts           # 请求日志查询页测试
│   └── flows.spec.ts              # 跨页面端到端业务链路测试
├── helpers/
│   └── db.ts                      # resetAll() / clearMockUpstreamRequests()
├── fixtures/
│   └── test-data.ts               # 测试数据工厂函数
└── playwright.config.ts           # 全局配置
```

## 最小可运行测试示例

```typescript
import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests } from "../../helpers/db";

test.describe("Example Page UI", () => {
  test.beforeEach(async ({ page }) => {
    // 1. 清空数据库和 mock-upstream 状态
    await resetAll();
    await clearMockUpstreamRequests();
    // 2. 导航到页面
    await page.goto("/your-path");
    // 3. 等待表格渲染完成
    await page.waitForSelector(".ant-table");
  });

  test("page renders basic elements", async ({ page }) => {
    await expect(page.getByText("页面标题")).toBeVisible();
  });
});
```

## 核心模式

### 1. 数据隔离 — beforeEach 中重置

每个 `test.describe` 的 `beforeEach` 必须调用 `resetAll()` 和 `clearMockUpstreamRequests()`：

```typescript
test.beforeEach(async ({ page }) => {
  await resetAll();                     // 清空 Postgres + ClickHouse
  await clearMockUpstreamRequests();    // 清空 mock-upstream 的请求记录
  await page.goto("/upstreams");
  await page.waitForSelector(".ant-table");
});
```

**`resetAll()` 做了什么：**
- 删除 `gateway_instance` 表（先删，因为 FK 关联）
- 删除 `upstream_llm` 表
- TRUNCATE ClickHouse 的 `request_log`，并轮询等待数据真正清空

**`clearMockUpstreamRequests()` 做了什么：**
- 调用 `DELETE http://mock-upstream:8090/__control/requests` 清空上游请求记录

### 2. 通过 Admin API 准备数据

UI 测试不直接操作数据库，而是调用 Admin API 创建测试数据：

```typescript
const BACKEND = "http://backend:8000";

// 创建上游
async function createUpstream(data: Record<string, unknown>) {
  const res = await fetch(`${BACKEND}/api/admin/upstreams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

// 使用示例
const upstream = await createUpstream({
  name: "Test Upstream",
  protocol: "openai",
  base_url: "http://mock-upstream:8090",
  api_key: "sk-test",
});
// upstream.id 可用于后续操作
```

### 3. Ant Design 选择器速查

| 目标 | 选择器 | 说明 |
|---|---|---|
| Modal 弹窗 | `.ant-modal` | 等待出现：`page.waitForSelector(".ant-modal")` |
| 关闭 Modal | `page.keyboard.press("Escape")` | 按 Escape 关闭弹窗 |
| 等待弹窗消失 | `page.waitForSelector(".ant-modal", { state: "hidden" })` | 链式 `.catch(() => {})` 忽略超时 |
| 表格容器 | `.ant-table` | 表格加载完成的标志 |
| 表格行 | `.ant-table-row` | 定位数据行 |
| 表单输入框 | `#name`、`#base_url`、`#api_key` | 通过 id 属性定位 |
| Select 下拉 | `.ant-select` | 点击触发：`.click()` |
| 下拉菜单 | `.ant-select-dropdown` | 等待出现后再选择选项 |
| 下拉选项 | `.ant-select-item-option` | 配合 `filter({ hasText: "..." })` |
| 主按钮 | `page.getByRole("button", { name: "确 定" })` | 注意 Ant Design 中文按钮的**空格** |
| Popconfirm | `.ant-popconfirm` | 二次确认弹窗 |
| Popconfirm 确认 | `.ant-popconfirm .ant-btn-primary` | 点击"确定"按钮 |
| 表单错误提示 | `.ant-form-item-explain-error` | 校验失败信息 |
| Toast 消息 | `.ant-message-notice` | 成功/失败提示 |
| RangePicker | `.ant-picker-range` | 日期范围选择器 |

### 4. Select 下拉选择的完整流程

```typescript
// 1. 点击 Select 打开下拉
await page.locator(".ant-select").click();
// 2. 等待下拉出现（排除 hidden 状态）
await page.waitForSelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
// 3. 选择选项
await page.locator(".ant-select-item-option").filter({ hasText: "OpenAI" }).click();
// 4. 等下拉关闭（可选，避免与后续操作冲突）
await page.waitForSelector(".ant-select-dropdown", { state: "hidden" }).catch(() => {});
```

如果页面上有多个 Select（如 Instance 页有"选择上游"和"选择认证模式"两个），用 `.nth()` 区分：

```typescript
await page.locator(".ant-modal .ant-select").first().click();   // 第一个
await page.locator(".ant-modal .ant-select").nth(1).click();    // 第二个
```

### 5. Modal 弹窗的 CRUD 操作模式

**创建：**
```typescript
await page.getByRole("button", { name: "添加上游 LLM" }).click();  // 打开 Modal
await page.waitForSelector(".ant-modal");
// ... 填写表单 ...
await page.getByRole("button", { name: "确 定" }).click();        // 提交
await expect(page.getByText("创建成功")).toBeVisible({ timeout: 5000 });
```

**编辑：**
```typescript
// 找到第一行的编辑按钮
await page.locator(".ant-table-row").first()
  .getByRole("button", { name: "编 辑" })  // 注意空格
  .click();
await page.waitForSelector(".ant-modal");
await page.locator("#name").clear();          // .clear() 清空旧值
await page.locator("#name").fill("新名称");
await page.getByRole("button", { name: "确 定" }).click();
await expect(page.getByText("更新成功")).toBeVisible({ timeout: 5000 });
```

**删除：**
```typescript
await page.locator(".ant-table-row").first()
  .getByRole("button", { name: "删 除" })
  .click();
await page.waitForSelector(".ant-popconfirm");
await page.locator(".ant-popconfirm .ant-btn-primary").click();   // 确认删除
await expect(page.getByText("删除成功")).toBeVisible({ timeout: 5000 });
await expect(page.getByText("要删除的项")).not.toBeVisible({ timeout: 5000 });
```

**关闭 Modal 并刷新：**
```typescript
await page.keyboard.press("Escape");
await page.waitForSelector(".ant-modal", { state: "hidden" }).catch(() => {});
await page.reload();
await page.waitForSelector(".ant-table");
```

## 编写新测试的检查清单

1. **导入** `test`、`expect` 来自 `@playwright/test`
2. **导入** `resetAll`、`clearMockUpstreamRequests` 来自 `../../helpers/db`
3. **定义** `const BACKEND = "http://backend:8000"`（如需调用 API 准备数据）
4. **每个** `test.describe` 中 `beforeEach` 调用 `resetAll()` + `clearMockUpstreamRequests()`
5. **每个** `test` 的 `async ({ page })` 中：
   - 导航后等待核心元素渲染：`await page.waitForSelector(".ant-table")`
   - 断言用 `await expect(...).toBeVisible({ timeout: 5000 })`
   - 操作 Modal 后清理状态（Escape 关闭 + reload）
6. 测试覆盖至少包含：**页面渲染**、**创建**、**编辑**、**删除**

## 常见问题

### Q: 为什么不用 `page.goto()` 的相对路径？
A: UI 项目的 `baseURL`（`playwright.config.ts`）已设为 `http://frontend:80`，所以 `/upstreams` 会解析为 `http://frontend:80/upstreams`。

### Q: 为什么 Modal 操作后要 `reload()`？
A: 页面可能不会自动刷新列表。`reload()` 确保表格展示最新数据，避免选择器找到旧状态的行。

### Q: 为什么 `.catch(() => {})` 出现在 `waitForSelector` 后面？
A: Ant Design Modal 有时已经从 DOM 移除了，`waitForSelector({ state: "hidden" })` 可能会超时报错。`.catch(() => {})` 吞掉这个非关键错误，让测试继续。

### Q: 如何处理 ClickHouse 的异步写入？
A: 日志测试中，通过 Admin API 发起代理请求后，需要轮询等待 ClickHouse 数据到达。参考 `log-page.spec.ts` 中的 `seedLogData()` 函数——用 for 循环最多 15 次，每次等 200ms。

### Q: 按钮文本中的空格是怎么回事？
A: Ant Design 中文按钮在两个字之间会自动插入空格（如 "编 辑"、"确 定"、"删 除"）。使用 `getByRole("button", { name: "编 辑" })` 时要注意这个空格。

### Q: 如何调试失败的测试？
A: 测试结果截图和视频保存在 `e2e/test-results/` 目录。也可以用 Playwright Inspector：

```bash
docker compose -f docker-compose.e2e.yml run --rm playwright \
  npx playwright test --project=ui --debug
```
