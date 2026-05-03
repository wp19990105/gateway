# E2E 测试实施计划

## 背景

当前项目有两层隔离测试（后端 vitest + 真实 DB，前端 vitest + jsdom + MSW），但没有任何测试覆盖完整的端到端链路。核心价值在集成——"用户配置上游 → 创建实例 → 通过网关转发 LLM 请求 → 记录日志到 ClickHouse"这个链条需要端到端验证。

## 框架选型：Playwright

- 原生 TypeScript 支持，与现有技术栈一致
- 一套框架同时覆盖 UI 测试（浏览器操作页面）和 API 测试（直接 HTTP 请求验证代理）
- 内置 SSE/streaming 验证能力
- 官方 Docker 镜像预装 Chromium，CI 友好

## 目录结构

```
gateway/e2e/
├── package.json
├── tsconfig.json
├── playwright.config.ts
├── Dockerfile
├── .dockerignore
├── mock-upstream/
│   ├── Dockerfile
│   ├── package.json
│   └── server.ts          # 模拟上游 LLM 服务器 + 控制 API
├── helpers/
│   ├── db.ts              # Postgres + ClickHouse 清理/填充
│   ├── global-setup.ts    # 等待所有服务就绪
│   └── global-teardown.ts
├── fixtures/
│   └── test-data.ts       # 测试数据工厂函数
└── tests/
    ├── api/
    │   ├── admin-upstreams.spec.ts   # 上游 CRUD（11 个用例）
    │   ├── admin-instances.spec.ts   # 实例 CRUD（10 个用例）
    │   ├── admin-logs.spec.ts        # 日志查询（6 个用例）
    │   └── proxy.spec.ts             # 代理转发核心流程（10 个用例）
    └── ui/
        ├── upstream-page.spec.ts     # 上游管理页面（6 个用例）
        ├── instance-page.spec.ts     # 实例管理页面（5 个用例）
        └── log-page.spec.ts          # 日志查看页面（4 个用例）
```

## 核心组件设计

### 1. Mock Upstream Server (`e2e/mock-upstream/server.ts`)

纯 Node.js HTTP 服务器（端口 8090），两个角色：

- **代理端口**：接受任意请求，返回预设响应（默认返回 mock OpenAI JSON 格式）
- **控制 API**（`/__control/` 前缀）：
  - `POST /__control/responses` — 配置响应匹配规则（pathPattern、statusCode、headers、body、delayMs、contentType）
  - `GET /__control/requests` — 获取所有接收到的请求记录
  - `DELETE /__control/requests` — 清空请求记录
- 支持 `text/event-stream` 分块流式响应

### 2. Docker Compose (`docker-compose.e2e.yml`)

```
services:
  test-postgres  (同现有 docker-compose.test.yml)
  test-clickhouse (同现有 docker-compose.test.yml)
  mock-upstream  (新构建，端口 8090)
  backend        (指向 test-* 和 mock-upstream)
  frontend       (nginx 生产构建，端口 3000:80)
  playwright     (官方 Playwright 镜像，执行测试)
```

- 后端 `depends_on` 带 `condition: service_healthy`
- 前端使用 nginx 生产构建，验证真实反向代理行为（包括 SSE `proxy_buffering off`）
- playwright 容器挂载 `./e2e/test-results` 以保留测试报告

### 3. Playwright 配置

- 两个项目：`api`（无浏览器，baseURL 指向 backend:8000）和 `ui`（Chromium，baseURL 指向 frontend:80）
- `workers: 1`（共享 DB，不能并行）
- `globalSetup` 轮询 `/health` 等待所有服务就绪

### 4. 数据隔离策略

- 每个 `describe` 的 `beforeEach` 中执行 `resetAll()`：
  - `DELETE FROM gateway_instance` → `DELETE FROM upstream_llm`
  - `TRUNCATE TABLE request_log`
  - `DELETE /__control/requests`（清空 mock upstream 请求记录）
- 测试数据通过 admin API 创建（不直接插入 DB），同时验证 API 正确性

## 关键测试用例（共 52 个）

### API 测试（37 个）

| 文件 | 用例数 | 覆盖重点 |
|------|--------|---------|
| admin-upstreams.spec.ts | 11 | CRUD 正常路径 + 校验错误 + 404 |
| admin-instances.spec.ts | 10 | CRUD + 级联删除 + upstream 外键 |
| admin-logs.spec.ts | 6 | 空日志、过滤（status_code/instance/path）、分页 |
| proxy.spec.ts | 10 | 核心：fixed/passthrough 认证、SSE 流式、错误转发、日志完整性 |

proxy.spec.ts 是最关键的测试文件，验证：
- 不存在/已禁用实例 → 502
- `auth_mode: fixed` → Authorization 头被替换为上游 key
- `auth_mode: passthrough` → 客户端 key 原样转发
- SSE 流式转发正确分块
- 上游错误码透传
- 请求/响应体+头完整记录到 ClickHouse

### UI 测试（15 个）

| 文件 | 用例数 | 覆盖重点 |
|------|--------|---------|
| upstream-page.spec.ts | 6 | 表格渲染、创建/编辑/删除表单流程、表单校验、API Key 遮罩 |
| instance-page.spec.ts | 5 | 创建（含上游选择）、编辑、复制路径、删除 |
| log-page.spec.ts | 4 | 过滤控件渲染、日志列表显示、状态码过滤、实例下拉填充 |

## 运行方式

```bash
# CI 单命令（构建、运行、退出）
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 仅运行 API 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=api

# 仅运行 UI 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

## 实施顺序

### Phase 1 — 基础设施（无测试）
1. 创建 `e2e/mock-upstream/`（server.ts + package.json + Dockerfile）
2. 创建 `e2e/package.json`、`tsconfig.json`、`playwright.config.ts`
3. 创建 `docker-compose.e2e.yml`
4. 创建 `e2e/Dockerfile`、`e2e/helpers/`（db.ts、global-setup.ts）
5. 启动完整 docker compose 栈，验证所有服务互通

### Phase 2 — API E2E 测试
6. 编写 `admin-upstreams.spec.ts`
7. 编写 `admin-instances.spec.ts`
8. 编写 `proxy.spec.ts`（最有价值）
9. 编写 `admin-logs.spec.ts`

### Phase 3 — UI E2E 测试
10. 编写 `upstream-page.spec.ts`
11. 编写 `instance-page.spec.ts`
12. 编写 `log-page.spec.ts`

### Phase 4 — 收尾
13. 添加 `.gitignore` 规则（`e2e/test-results/`、`e2e/node_modules/`）
14. 更新 CLAUDE.md 添加 E2E 测试命令

## 注意事项

- Mock upstream 的 `baseUrl` 在测试数据中必须是容器网络内的地址 `http://mock-upstream:8090`
- ClickHouse `TRUNCATE TABLE` 是异步的，清理后需 `SELECT count()` 等待完成
- UI 测试需要 `browserContext.grantPermissions(['clipboard-read', 'clipboard-write'])` 以支持复制按钮测试
- Playwright `workers: 1` 确保测试串行运行，避免跨测试 DB 竞争

## 验证方法

1. Phase 1 完成后：`docker compose -f docker-compose.e2e.yml up -d` 能启动所有服务，`curl http://localhost:8000/health` 返回 200
2. 每个 spec 文件完成后：单独运行该文件验证全部通过
3. 全部完成后：运行完整命令验证所有 52 个用例通过
4. 确保 `--exit-code-from playwright` 能正确传递测试退出码
