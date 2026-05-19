# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

LLM 网关系统 — 一个反向代理，在客户端和上游 LLM 提供商（OpenAI 兼容、Anthropic 兼容）之间转发请求，并记录所有流量到 ClickHouse。

## 常用命令

### 后端（TypeScript Fastify）

```bash
cd backend
pnpm install
pnpm run dev        # 开发服务器，端口 8000，tsx watch 热重载
pnpm run build      # tsc 编译 TypeScript 到 dist/
pnpm run start      # 生产启动，tsx 直接运行 src/index.ts
pnpm run db:generate  # 根据 schema.ts 变更生成 Drizzle Kit 迁移文件
pnpm run db:migrate   # 直接执行待应用的迁移（通常无需手动运行，initDB 自动执行）
pnpm run lint       # ESLint 检查
pnpm run format     # Prettier 格式化
```

### 前端（React + Vite + TypeScript）

```bash
cd frontend
pnpm install
pnpm run dev        # 开发服务器，端口 3000，/api 和 /gateway 代理到 localhost:8000
pnpm run build      # 生产构建到 dist/
pnpm run lint       # ESLint 检查
pnpm run format     # Prettier 格式化
```

### Docker Compose（全栈）

```bash
docker compose up -d              # 启动所有服务（postgres, clickhouse, backend, frontend）
docker compose up -d --build      # 重新构建并启动
docker compose logs -f backend    # 查看后端日志
```

### 单元测试

```bash
# 启动测试数据库（首次运行或之前已 docker compose down）
docker compose -f docker-compose.test.yml up -d

# 后端测试（vitest）
cd backend
pnpm run test           # 单次运行
pnpm run test:watch     # watch 模式

# 前端测试（vitest）
cd frontend
pnpm run test           # 单次运行
pnpm run test:watch     # watch 模式

# 用完后关闭测试数据库
docker compose -f docker-compose.test.yml down
```

**测试数据库**：`docker-compose.test.yml` 启动专用 test-postgres（端口 5433）和 test-clickhouse（端口 8124），与开发数据库隔离。vitest 配置通过 `env` 覆盖 `config.ts` 的连接参数指向测试库。

### E2E 测试（Playwright）

```bash
# 完整 CI 运行（构建、启动所有服务、运行测试、退出）
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 仅运行 API 测试（37 个用例）
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=api

# 仅运行 UI 测试（15 个用例）
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

**E2E 架构**：`docker-compose.e2e.yml` 启动 6 个服务：
- `test-postgres`、`test-clickhouse` — 隔离的测试数据库
- `mock-upstream` — 模拟上游 LLM 服务器（端口 8090），支持控制 API 配置响应
- `backend` — 指向测试数据库和 mock-upstream
- `frontend` — nginx 生产构建
- `playwright` — 官方 Playwright Docker 镜像，执行测试

**数据隔离**：每个测试 `describe` 的 `beforeEach` 执行 `resetAll()` 清空 Postgres 和 ClickHouse，并通过 admin API 创建测试数据（不直接插入 DB）。

## 架构

```
客户端 → Nginx(:80) → 前端静态文件
                    → /api/* 代理到 backend:8000
                    → /gateway/* 代理到 backend:8000（流式传输，buffering off）

backend:8000 → Fastify
  ├── /api/admin/*  (adminRoutes)    — CRUD 管理上游和实例，查询日志
  ├── /gateway/*    (proxyRoutes)    — LLM 反向代理，转发到上游
  └── /health                        — 健康检查（检查 Postgres + ClickHouse 连通性）
```

### 后端分层 (`backend/src/`)

| 文件 | 职责 |
|---|---|
| `index.ts` | Fastify 应用入口，生命周期管理 DB 初始化和 ClickHouse 连接 |
| `config.ts` | 环境变量配置，从 `process.env` 读取；导出 `settings` 对象和拼接好的 `DATABASE_URL`（供 Drizzle Kit 使用） |
| `db.ts` | pg Pool + Drizzle ORM 初始化，启动时自动运行 Drizzle Kit 迁移 |
| `schema.ts` | Drizzle 表定义：`upstreamLLM`、`gatewayInstance` |
| `validation.ts` | Zod 请求/响应校验 schema |
| `routes/admin.ts` | Admin REST API（CRUD upstreams、instances、logs） |
| `routes/proxy.ts` | 核心代理逻辑：根据 instance 配置将请求转发到上游 LLM |
| `clickhouse.ts` | ClickHouse 客户端：连接管理 + 插入/查询 request_log 表 |

### 前端分层 (`frontend/src/`)

| 文件 | 职责 |
|---|---|
| `App.tsx` | 根组件：Ant Design Layout + react-router-dom 路由 |
| `pages/UpstreamPage.tsx` | 上游 LLM 配置的 CRUD 表格 |
| `pages/InstancePage.tsx` | 网关实例的 CRUD 表格 |
| `pages/LogPage.tsx` | ClickHouse 请求日志查询（时间范围、状态码、实例、路径过滤） |
| `services/api.ts` | Axios 实例，baseURL=`/api/admin`，封装所有 API 调用 |
| `types/index.ts` | 共享 TypeScript 类型定义（Upstream、Instance、LogEntry 等） |

### 数据存储

- **PostgreSQL**：运营数据 — `upstream_llm`、`gateway_instance` 表
- **ClickHouse**：请求日志 — `request_log` 表（MergeTree，按 timestamp+instance_id 排序）

### 代理认证模式（`auth_mode`）

- `fixed`：网关用数据库中存储的 `upstream.api_key` 替换请求的 `Authorization` 或`x-api-key` 头。根据上游的 protocol 字段区分，openai 协议则替换`Authorization`，anthropic 协议则替换`x-api-key`
- `passthrough`：原样转发客户端的 `Authorization`或`x-api-key` 头到上游


### 数据库迁移

修改 `schema.ts` 后生成迁移文件：
```bash
cd backend
pnpm run db:generate   # 根据 schema.ts 变更生成迁移 SQL
```

- 迁移文件在 `backend/drizzle/` 中，必须提交到 git
- 启动时 `initDB()` 自动运行未执行的迁移
- 永远不要手动编辑已提交的迁移文件
- 初始迁移已添加 `IF NOT EXISTS`，安全适用于已有数据库

## 重要注意事项

- **环境变量**：容器内环境变量名（`POSTGRES_HOST` 等）与 `config.ts` 中读取的 `process.env.POSTGRES_HOST` 严格一致。docker-compose.yml 通过 `.env` 中的 `BACKEND_*` 变量间接设置容器环境变量，这一映射关系保持不变。`UPSTREAM_TIMEOUT_MS`（默认 120000）控制向上游 LLM 发起请求的超时时间。
- **Admin API 无认证**：`/api/admin/*` 路由没有任何认证机制，仅依赖 CORS（allow_origins=["*"]）。
- **前端 API base URL 硬编码**：`api.ts` 中 baseURL 写死为 `/api/admin`，依赖 Vite 开发代理或 nginx 生产代理转发到后端。
- **Drizzle `$defaultFn`**：id、created_at、updated_at 的默认值在应用层生成（`$defaultFn`），而非依赖数据库 DEFAULT 约束。这是因为旧 Python SQLAlchemy 建表时也没有 DB 级默认值。不要改用 `defaultRandom()` 或 `defaultNow()`。
- **数据库迁移**：使用 Drizzle Kit 管理 schema 变更。修改 `schema.ts` 后运行 `pnpm run db:generate` 生成迁移 SQL，提交到版本控制。启动时 `initDB()` 自动执行未应用的迁移。迁移文件在 `backend/drizzle/` 中。
- **TypeScript 严格模式**：前后端 `tsconfig.json` 均启用 `strict: true`。前端 `noEmit: true`（由 Vite 处理编译），后端 `noEmit: false`（编译到 `dist/`，生产 Docker 用 `node dist/index.js` 运行）。开发时仍用 `tsx` 直接运行 `.ts` 文件。
- **后端运行时**：开发使用 `tsx watch` 热重载。生产 Docker 使用两阶段构建，`tsc` 编译后 `node dist/index.js` 运行。
- **ESLint + Prettier**：前端配置了 ESLint（`eslint.config.js`）和 Prettier（`.prettierrc`），`pnpm run lint` 检查，`pnpm run format` 格式化。`noUnusedLocals` 和 `noUnusedParameters` 已启用。
