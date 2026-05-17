# E2E 测试

## 架构总览

```
docker compose -f docker-compose.e2e.yml up --build
```

启动 **6 个容器**，在隔离网络 `e2e-net` 中运行：

| 服务 | 镜像/构建 | 端口(内部) | 作用 |
|---|---|---|---|
| `test-postgres` | postgres:16-alpine | 5432 | 隔离的测试数据库，db: `gateway_test` |
| `test-clickhouse` | clickhouse/clickhouse-server:26.3-alpine | 8123 | 隔离的测试 ClickHouse，db: `gateway_test` |
| `mock-upstream` | `./e2e/mock-upstream` | 8090 | 模拟上游 LLM 服务器，可编程控制响应 |
| `backend` | `./backend` | 8000 | 网关后端，指向测试数据库和 mock-upstream |
| `frontend` | `./frontend` | 80 | Nginx 生产构建，`/api` 和 `/gateway` 代理到 backend |
| `playwright` | `./e2e` | - | 执行 Playwright 测试，结果挂载到 `./e2e/test-results` |

## 目录结构

```
e2e/
├── playwright.config.ts      # Playwright 配置（2 个 project：api / ui）
├── Dockerfile                # Playwright 容器镜像（基于 mcr.microsoft.com/playwright）
├── package.json              # 依赖：@playwright/test、pg、@clickhouse/client
├── tsconfig.json
├── mock-upstream/
│   ├── server.ts             # 纯 Node.js HTTP 模拟上游，零依赖
│   └── Dockerfile            # 基于 node:22-alpine，node --experimental-strip-types 运行
├── helpers/
│   ├── db.ts                 # resetAll() / clearMockUpstreamRequests()
│   ├── global-setup.ts       # 等待 backend 和 mock-upstream 健康检查通过
│   └── global-teardown.ts    # 打印完成日志
├── fixtures/
│   └── test-data.ts          # upstreamPayload() / instancePayload() 工厂函数
├── tests/
│   ├── api/                  # API 测试（纯 HTTP，无浏览器）
│   │   ├── admin-upstreams.spec.ts
│   │   ├── admin-instances.spec.ts
│   │   ├── admin-logs.spec.ts
│   │   └── proxy.spec.ts
│   └── ui/                   # UI 测试（Chromium 浏览器）
│       ├── upstream-page.spec.ts
│       ├── instance-page.spec.ts
│       └── log-page.spec.ts
└── test-results/             # 测试结果输出（gitignore）
```

## 运行方式

```bash
# 完整运行（构建镜像 → 启动服务 → 运行全部测试 → 退出）
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 仅 API 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=api

# 仅 UI 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

## mock-upstream 详解

mock-upstream 是纯 Node.js HTTP 服务器，**零依赖**，完整模拟上游 LLM 提供商的行为：

### 默认行为
- 任何未匹配的路径返回 **OpenAI 格式** `chat.completion` JSON，状态码 200
- `/sse*` 路径自动返回 **SSE 流式响应**（5 个 chunk，含 `[DONE]`）

### 控制 API (`/__control/*`)

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET` | `/__control/health` | 健康检查，返回 `{"status":"ok"}` |
| `GET` | `/__control/requests` | 获取所有已记录的请求（方法、URL、头、body、时间戳） |
| `DELETE` | `/__control/requests` | 清空请求记录 |
| `POST` | `/__control/responses` | 配置自定义响应规则（见下方） |
| `DELETE` | `/__control/responses` | 重置所有响应规则 |

### 自定义响应规则

```json
{
  "pathPattern": "/error-path",
  "statusCode": 500,
  "body": "{\"error\":\"internal\"}",
  "headers": {},
  "delayMs": 0,
  "contentType": "application/json"
}
```

路径匹配优先级：精确匹配 → glob 匹配 → SSE 匹配 → 默认规则。

## 测试设计原则

### 数据隔离
每个 `test.describe` 的 `beforeEach` 调用 `resetAll()` 清空 Postgres（`gateway_instance`、`upstream_llm`）和 ClickHouse（`request_log`），确保测试间无数据泄露。

### ClickHouse 异步处理
ClickHouse 插入是异步的，日志测试使用 **轮询模式**（`pollLogs` / for 循环最多 15 次，每次 200ms 间隔）等待数据到达。

### 单 worker 执行
`playwright.config.ts` 设置 `workers: 1`，避免并发测试互相干扰共享的数据库和 mock-upstream 状态。

### API 测试使用两种请求方式
- **Playwright `request` fixture**：大部分 API 测试用 `test({ request })` 的 `request.get/post/put/delete`
- **原生 `fetch`**：proxy.spec.ts 中部分测试用原生 fetch，原因是需要灵活控制请求头（如 `Authorization`），验证认证头替换逻辑

### UI 测试使用 Ant Design 选择器
- 定位 Modal：`.ant-modal`
- 定位表格：`.ant-table`、`.ant-table-row`
- 定位表单：`#name`、`.ant-select`、`.ant-select-item-option`
- 定位操作按钮：`getByRole("button", { name: "编 辑" })`
- 等待异步：`waitForSelector` + `{ timeout: 5000 }`

## 测试覆盖全景

### API 测试（4 个文件）

| 文件 | 测试内容 |
|---|---|
| `admin-upstreams.spec.ts` | 上游 CRUD：创建/列表/详情/更新/删除、404 处理、字段校验 |
| `admin-instances.spec.ts` | 实例 CRUD：创建/列表/详情/更新/删除、外键关联、字段校验 |
| `admin-logs.spec.ts` | 日志查询：分页、按状态码过滤、按实例过滤、按路径搜索、空结果 |
| `proxy.spec.ts` | 代理核心：502（实例不存在/上游不可达）、fixed/passthrough 认证、状态码透传、SSE 流式、请求体转发、GET 请求、ClickHouse 记录 |

### UI 测试（3 个文件）

| 文件 | 测试内容 |
|---|---|
| `upstream-page.spec.ts` | 页面渲染、创建/编辑/删除 Modal 操作、表单校验、API Key 脱敏 |
| `instance-page.spec.ts` | 页面渲染、创建（含下拉选择上游和认证模式）、复制地址、编辑、删除 |
| `log-page.spec.ts` | 页面渲染、过滤器控件、表格数据显示、状态码下拉、实例下拉 |
