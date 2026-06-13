# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 常用命令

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
pnpm run test       # vitest 单次运行
pnpm run test:watch # vitest watch 模式
```

## 架构

```
backend:8000 → Fastify
  ├── /api/admin/*  (adminRoutes)    — CRUD 管理上游和实例，查询日志
  ├── /api/docs     (Swagger UI)     — 自动生成的 OpenAPI 接口文档
  ├── /gateway/*    (proxyRoutes)    — LLM 反向代理，转发到上游
  └── /health                        — 健康检查（检查 Postgres + ClickHouse 连通性）
```

## 分层 (`src/`)

| 文件 | 职责 |
|---|---|
| `index.ts` | Fastify 应用入口，生命周期管理 DB 初始化和 ClickHouse 连接，注册 Swagger |
| `config.ts` | 环境变量配置，从 `process.env` 读取；导出 `settings` 对象和拼接好的 `DATABASE_URL`（供 Drizzle Kit 使用） |
| `db.ts` | pg Pool + Drizzle ORM 初始化，启动时自动运行 Drizzle Kit 迁移 |
| `schema.ts` | Drizzle 表定义：`upstreamLLM`、`gatewayInstance` |
| `validation.ts` | Zod 校验 schema + `zod-to-json-schema` 导出的 JSON Schema（供 Fastify route schema 和 Swagger 使用） |
| `routes/admin.ts` | Admin REST API，各路由通过 `schema` 选项声明入参 JSON Schema，Fastify 自动校验 |
| `routes/proxy.ts` | 核心代理逻辑：根据 instance 配置将请求转发到上游 LLM |
| `clickhouse.ts` | ClickHouse 客户端：连接管理 + 插入/查询 request_log 表 |
| `swagger.d.ts` | 扩展 FastifySchema 类型，支持 Swagger 的 tags/summary 等属性 |

## 数据存储

- **PostgreSQL**：运营数据 — `upstream_llm`、`gateway_instance` 表
- **ClickHouse**：请求日志 — `request_log` 表（MergeTree，按 timestamp+instance_id 排序）

## 代理认证模式（`auth_mode`）

- `fixed`：网关用数据库中存储的 `upstream.api_key` 替换请求的认证头。openai 协议替换 `Authorization`；anthropic 协议根据客户端实际使用的认证头（`Authorization` 或 `x-api-key`）选择性替换，两者都不带时默认写入 `x-api-key`
- `passthrough`：原样转发客户端的 `Authorization` 或 `x-api-key` 头到上游

## 数据库迁移

修改 `schema.ts` 后生成迁移文件：
```bash
pnpm run db:generate   # 根据 schema.ts 变更生成迁移 SQL
```

- 迁移文件在 `drizzle/` 中，必须提交到 git
- 启动时 `initDB()` 自动运行未执行的迁移
- 永远不要手动编辑已提交的迁移文件
- 初始迁移已添加 `IF NOT EXISTS`，安全适用于已有数据库

## 重要注意事项

- **环境变量**：容器内环境变量名（`POSTGRES_HOST` 等）与 `config.ts` 中读取的 `process.env.POSTGRES_HOST` 严格一致。docker-compose.yml 通过 `.env` 中的 `BACKEND_*` 变量间接设置容器环境变量，这一映射关系保持不变。`UPSTREAM_TIMEOUT_MS`（默认 120000）控制向上游 LLM 发起请求的超时时间。
- **Admin API 无认证**：`/api/admin/*` 路由没有任何认证机制，仅依赖 CORS（allow_origins=["*"]）。
- **Drizzle `$defaultFn`**：id、created_at、updated_at 的默认值在应用层生成（`$defaultFn`），而非依赖数据库 DEFAULT 约束。不要改用 `defaultRandom()` 或 `defaultNow()`。
- **运行时**：开发使用 `tsx watch` 热重载。生产 Docker 使用两阶段构建，`tsc` 编译后 `node dist/index.js` 运行。
