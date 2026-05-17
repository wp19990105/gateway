# 后端单元测试说明

## 测试架构

| 项目 | 说明 |
|---|---|
| 测试框架 | vitest 4.x |
| 运行环境 | node |
| HTTP 测试 | Fastify `app.inject()`（进程内注入请求，无需 TCP 端口） |
| 外部 HTTP mock | nock（拦截代理路由对上游 LLM 的出站请求） |
| 数据库 | 真实 PostgreSQL + ClickHouse（测试专用实例，通过 docker compose 启动） |
| 配置文件 | `backend/vitest.config.ts` |

vitest 配置要点：
- `globals: true` — 测试函数（`describe`、`it`、`expect` 等）无需 import
- `environment: "node"` — 标准 Node.js 环境
- `fileParallelism: false` — **禁用并行执行**，因为多个测试文件共享同一个数据库，并行会导致数据冲突
- `env` — 覆盖 `config.ts` 中的数据库连接参数，连接到测试专用实例（PostgreSQL:5433, ClickHouse:8124）
- `teardownTimeout: 10000` — 10 秒清理超时

## 辅助文件说明

### setup.ts — 全局初始化

每个测试文件运行前执行一次，负责：

1. **初始化 PostgreSQL**：调用 `initDB()`，执行 `CREATE TABLE IF NOT EXISTS` 创建 `upstream_llm` 和 `gateway_instance` 表
2. **初始化 ClickHouse**：调用 `initClickHouse()`，创建 `request_log` 表。含重试逻辑（最多 5 次、间隔 2 秒），应对 ClickHouse 容器启动较慢的情况

### helpers.ts — Fastify 应用工厂

提供两个工厂函数，创建无日志的 Fastify 实例用于测试：

- **`buildAdminApp()`**：注册 `adminRoutes`，路由前缀 `/api/admin`
- **`buildProxyApp()`**：注册 `proxyRoutes`，路由前缀读取 `config.ts` 中的 `gatewayBasePath`（默认 `/gateway`）

两个函数都调用 `app.ready()` 确保路由注册完成后再返回实例。

## 测试文件说明

### 1. `routes/admin.test.ts` — Admin API CRUD 测试

**对应路由**：`src/routes/admin.ts`

**测试架构**：
- `beforeAll`：创建 Fastify 实例，清空 ClickHouse
- `afterAll`：关闭应用
- `afterEach`：清空两张表（`gatewayInstance` 先删，`upstreamLLM` 后删）+ 清空 ClickHouse

#### Upstream CRUD（5 个 describe 块，10 个用例）

| 用例 | 说明 |
|---|---|
| **POST /upstreams** | |
| creates a new upstream and returns 201 | 创建上游，验证返回 201 且包含 id、name、protocol、baseUrl、apiKey |
| rejects missing required fields | 缺少必填字段时返回 400 |
| **GET /upstreams** | |
| returns empty list when no upstreams exist | 无数据时返回空数组 `[]` |
| returns all upstreams ordered by created_at desc | 创建两条数据后，验证按创建时间倒序排列（最新的在前） |
| **GET /upstreams/:id** | |
| returns a single upstream | 先创建再查询，验证返回数据匹配 |
| returns 404 for non-existent id | 查询不存在的 UUID 返回 404 + `{ detail: "Upstream not found" }` |
| **PUT /upstreams/:id** | |
| updates an upstream | 更新名称，验证返回 200 且 name 已变更 |
| returns 404 for non-existent id | 更新不存在的 UUID 返回 404 |
| **DELETE /upstreams/:id** | |
| deletes an upstream | 删除后返回 204，再次 GET 验证返回 404 |
| returns 404 for non-existent id | 删除不存在的 UUID 返回 404 |

#### Instance CRUD（5 个 describe 块，5 个用例）

每个 Instance 测试依赖一个上游，由 `beforeEach` 在每个用例前创建：

| 用例 | 说明 |
|---|---|
| **POST /instances** | |
| creates an instance with valid data | 创建实例，验证返回 201 且 pathPrefix 自动生成 |
| rejects invalid auth_mode | 传入非法 authMode 值返回 400 |
| **GET /instances** | |
| returns instances with created_at ordering | 验证列表返回且含实例名称 |
| **GET /instances/:id** | |
| returns 404 for non-existent id | 查询不存在的 UUID 返回 404 |
| **PUT /instances/:id** | |
| updates an instance | 更新 enabled 和 name，验证变更生效 |
| **DELETE /instances/:id** | |
| deletes an instance | 删除后返回 204 |

#### Log Query（4 个 describe 块，13 个用例）

测试数据通过 `insertLog()` 直接写入 ClickHouse，`afterEach` 中通过 `TRUNCATE TABLE request_log` 清理：

| 用例 | 说明 |
|---|---|
| **basic queries** | |
| returns empty results when no logs exist | 无数据时返回 `{ items: [], total: 0 }` |
| returns paginated results with default page and page_size | 默认 page=1, page_size=20，按 timestamp 倒序 |
| returns correct page when using custom page and page_size | 自定义 page_size=2，验证返回数量和分页参数 |
| returns second page with correct items | page=2 时返回正确的第二页数据 |
| **filtering** | |
| filters by start_time | 只返回 start_time 之后的日志 |
| filters by end_time | 只返回 end_time 之前的日志 |
| filters by start_time and end_time together | 时间范围交集过滤 |
| filters by status_code | 按 HTTP 状态码过滤 |
| filters by instance_id | 按实例 ID 过滤 |
| filters by path_search | 按路径模糊搜索（LIKE %...%） |
| combines multiple filters | 多个条件 AND 组合过滤 |
| returns empty results when filters match nothing | 过滤条件无匹配时返回空数组 |
| **response fields** | |
| returns all expected log fields | 验证返回字段包含 timestamp、status_code、latency_ms 等 |

### 2. `index.test.ts` — 健康检查端点测试

**对应路由**：`src/index.ts` 中的 `GET /health`

| 用例 | 说明 |
|---|---|
| returns 200 with ok status when all services are healthy | 验证 postgres 和 clickhouse 均为 "ok" |

### 3. `routes/proxy.test.ts` — 代理转发测试

**对应路由**：`src/routes/proxy.ts`（核心网关功能）

**测试架构**：
- `beforeAll`：创建 Fastify 实例
- `afterAll`：关闭应用 + 清理 nock
- `afterEach`：清空数据库 + 清理 nock + 清空 ClickHouse

#### 实例查找（2 个用例）

| 用例 | 说明 |
|---|---|
| returns 502 for unknown instance path | 请求不存在的路径前缀，返回 502 + `"Instance not found or disabled"` |
| returns 502 for disabled instance | 数据库中实例 enabled=false，返回 502 |

#### auth_mode: fixed（2 个用例）

| 用例 | 说明 |
|---|---|
| replaces Authorization header for openai | 客户端发 `authorization: Bearer client-key`，网关替换为 `Bearer sk-upstream-key`（数据库中存储的 key），nock 验证替换后的 header |
| sets x-api-key header for anthropic | 客户端发 `x-api-key: client-key`，网关替换为 `sk-ant-upstream-key`，nock 验证 `x-api-key` header |

> 认证替换规则见 CLAUDE.md 中的代理认证模式说明：fixed 模式下，openai 协议替换 `Authorization` 头，anthropic 协议替换 `x-api-key` 头。

#### auth_mode: passthrough（1 个用例）

| 用例 | 说明 |
|---|---|
| forwards the client's Authorization header unchanged | 客户端的 `authorization: Bearer client-original-key` 原样转发到上游 |

#### 上游错误处理（2 个用例）

| 用例 | 说明 |
|---|---|
| returns 502 when upstream responds with 500 | 上游返回 500，网关原样返回 500 |
| returns 502 when upstream is unreachable | nock 模拟 `ECONNREFUSED`，网关返回 502 |

#### SSE 流式转发（1 个用例）

| 用例 | 说明 |
|---|---|
| forwards SSE stream from upstream | nock 返回 `text/event-stream` 格式数据，验证响应体包含 `"data:"` 和 `"[DONE]"` |

#### ClickHouse 日志写入（3 个用例）

| 用例 | 说明 |
|---|---|
| writes request log to ClickHouse on successful proxy request | 代理请求成功后，通过 `queryLogs()` 验证 ClickHouse 中写入的日志包含正确的 instance_id、status_code、method、upstream_name |
| writes request log with error_msg when upstream returns 500 | 上游返回 500 时，验证 ClickHouse 日志中 status_code=500 且 error_msg 为空 |
| writes request log with error_msg when upstream is unreachable | 上游不可达时，验证 ClickHouse 日志中 status_code=502 且 error_msg 有内容 |

#### 并发请求（1 个用例）

| 用例 | 说明 |
|---|---|
| handles multiple concurrent requests to the same instance | 使用 `Promise.all` 同时发送 3 个请求到同一实例，验证全部返回 200 且 ClickHouse 中记录了 3 条日志 |

## 公共模式

### 数据库清理

每个测试文件在 `afterEach` 中清空两张表：

```ts
await db.delete(gatewayInstance);  // 先删子表
await db.delete(upstreamLLM);       // 再删父表
```

利用 Drizzle ORM 直接执行 SQL，不使用 `TRUNCATE` 或 `DROP TABLE`。

### HTTP 注入测试

使用 Fastify 的 `app.inject()` 模拟 HTTP 请求，无需真实网络连接：

```ts
const res = await app.inject({
  method: "POST",
  url: "/api/admin/upstreams",
  headers: { authorization: "Bearer xxx" },
  payload: { name: "test" },   // JSON body
});
// res.statusCode, res.json(), res.body
```

### nock 拦截外部请求

proxy.test.ts 使用 nock 模拟上游 LLM 的响应：

```ts
const scope = nock("https://api.openai.com")
  .post("/v1/chat/completions")
  .matchHeader("authorization", "Bearer sk-upstream-key")  // 验证网关替换 header
  .reply(200, { choices: [...] });

// 测试后验证 mock 确实被调用
expect(scope.isDone()).toBe(true);
```

`afterEach` 和 `afterAll` 中调用 `nock.cleanAll()` 防止 mock 泄露。

### 测试数据构造

不使用 fixture 文件或 faker 库，所有测试数据在用例中以内联对象构造：

```ts
const validUpstream = {
  name: "Test OpenAI",
  protocol: "openai" as const,
  base_url: "https://api.openai.com",
  api_key: "sk-test123",
};
```

## 改进建议


