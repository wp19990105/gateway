# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

LLM 网关系统 — 一个反向代理，在客户端和上游 LLM 提供商（OpenAI 兼容、Anthropic 兼容）之间转发请求，并记录所有流量到 ClickHouse。

**技术栈**：TypeScript（strict） + Fastify 5 + React 19 + Ant Design 6 + Drizzle ORM + PostgreSQL 16 + ClickHouse，所有子项目使用 **pnpm**（`packageManager: pnpm@10.33.2`）。

## 首次设置

```bash
cp .env.example .env       # 按需修改密码（默认 CHANGE_ME）
docker compose up -d        # 启动所有服务 → http://localhost
```

## 子项目

| 目录 | 职责 | 详情 |
|---|---|---|
| `backend/` | Fastify API 服务（开发:8000，生产通过 Nginx:80） | [backend/CLAUDE.md](backend/CLAUDE.md) |
| `frontend/` | React + Vite 管理面板（开发:3000，生产通过 Nginx:80 提供静态文件） | [frontend/CLAUDE.md](frontend/CLAUDE.md) |
| `e2e/` | Playwright E2E 测试 | [e2e/CLAUDE.md](e2e/CLAUDE.md) |
| `e2e/mock-upstream/` | 模拟上游 LLM 服务器（端口 8090） | [e2e/mock-upstream/CLAUDE.md](e2e/mock-upstream/CLAUDE.md) |

各子项目均为独立项目（各自有 `package.json`/`tsconfig.json`）。

## 服务端口

| 服务 | 开发 | 生产（Docker） |
|---|---|---|
| Nginx（前端静态文件 + 反向代理） | — | **80** |
| Backend | **8000** | 8000（仅容器内，Nginx 代理对外） |
| Frontend（Vite dev server） | **3000** | — |
| PostgreSQL | 5432 | 5432 |
| ClickHouse HTTP | 8123 | 8123 |

**生产环境**用户只访问 Nginx 的 80 端口；`/api/*` 和 `/gateway/*` 由 Nginx 代理到 backend:8000（`/gateway/*` 禁用 buffering 以支持 SSE 流式传输）。

## Docker Compose

| 文件 | 用途 | 服务 |
|---|---|---|
| `docker-compose.yml` | 主开发环境 | postgres, clickhouse, backend, frontend（Nginx） |
| `docker-compose.test.yml` | 单元测试、集成测试数据库 | test-postgres (:5433), test-clickhouse (:8124) |
| `docker-compose.e2e.yml` | E2E 全栈测试 | test-postgres, test-clickhouse, mock-upstream, backend, frontend, playwright |

```bash
docker compose up -d              # 启动开发环境
docker compose -f docker-compose.test.yml up -d   # 启动测试数据库
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright  # E2E
```

测试数据库启动后运行单元测试：
```bash
cd backend && pnpm run test
cd frontend && pnpm run test

# 运行单个测试文件/用例（vitest）
cd backend && pnpm run test -- -t "should create upstream"
cd frontend && pnpm run test -- -t "UpstreamPage"
```

E2E 测试（详细见 [e2e/CLAUDE.md](e2e/CLAUDE.md)）：
```bash
# Docker 一键运行
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 宿主机本地调试：先启动服务，再运行测试
docker compose -f docker-compose.e2e.yml up -d --build test-postgres test-clickhouse mock-upstream backend frontend
cd e2e && npx playwright test --ui
```

## 架构总览

```
客户端 → Nginx(:80) → 前端静态文件
                    → /api/* 代理到 backend:8000
                    → /gateway/* 代理到 backend:8000（流式传输，buffering off）

backend:8000 → Fastify
  ├── /api/admin/*  — CRUD 管理上游和实例，查询日志
  ├── /gateway/*    — LLM 反向代理
  └── /health       — 健康检查
```

## 环境变量

`.env` 文件统一管理所有配置，`docker-compose.yml` 将变量注入容器。

## Docs-as-Code（项目文档）

本项目采用 **Docs-as-Code** 理念：文档与代码同等对待——版本化、随代码同步更新、通过 PR 评审。

### ⚠️ 硬性规则：改了代码必须同步文档

**每一次代码变更（不论大小）都必须检查关联文档是否需要同步更新。** 这是强制要求，没有例外。

代码改动完成后，按以下清单检查：

```
□ 是否涉及新的环境变量？     → 更新 .env.example + docker-compose + 配置文件文档
□ 是否修改了 API 路由/接口？  → 更新需求文档 + Swagger 会自动同步
□ 是否修改了代理/转发逻辑？  → 更新 docs/tech-specs/proxy/runtime.md + 检查 tech-overview.md 数据流描述
□ 是否修改了前端页面？       → 更新 docs/requirements/ 对应子系统的需求文档
□ 是否新增了测试用例？       → 更新 docs/test-specs/ 对应测试方案文档
□ 是否新增了函数/工具？      → 更新 docs/test-specs/unit/ 的函数清单
□ 是否修改了数据库 schema？  → 更新架构文档 data-model.md + 生成迁移文件
□ 是否修改了 Docker 配置？   → 更新 docker-compose 文件 + docs/architecture/deployment.md
□ 是否修改了技术栈/依赖？    → 更新 docs/architecture/tech-overview.md 第6章技术栈表
□ 是否修改了架构图/流程图？  → 优先使用 Mermaid 语法
```

**可以在改动前或改动过程中调用 `sync-docs` skill 帮助识别需要同步的文档。**

[docs/](docs/) 按 **需求→技术方案→测试方案→架构→决策** 五层组织，Claude 执行任务时按需加载，不要全量读取。入口文件 [docs/docs-guide.md](docs/docs-guide.md) 包含完整维护规范与索引。

**开发时按需加载**：

| 要做什么 | 读什么 |
|---|---|
| 修改代理路由、认证、转发逻辑 | `docs/requirements/proxy/` + `docs/tech-specs/proxy/` |
| 修改日志查询、timeline、分析页面 | `docs/requirements/observability/` + `docs/tech-specs/observability/` |
| 编写 E2E 测试 | `docs/test-specs/e2e/` |
| 编写 API/单元测试 | `docs/test-specs/api/`、`docs/test-specs/unit/`、`docs/test-specs/frontend/` |
| 理解整体架构、数据模型、部署 | `docs/architecture/` |
| 了解历史决策 | `docs/decisions/` |

**API 接口文档**由 `@fastify/swagger` 自动生成 → `http://localhost/api/docs`，无需手动维护。

## Skill 体系

文档维护以 **Skill 为主、手动编辑为辅**。

### 文档绘图规范

所有文档中的架构图、流程图、数据流图、时序图等**优先使用 [Mermaid](https://mermaid.js.org/) 语法**。推荐使用的图表类型：

| 用途 | Mermaid 类型 | 示例场景 |
|---|---|---|
| 系统架构 | `graph TD` / `graph LR` | 服务拓扑、模块依赖 |
| 业务流程 | `sequenceDiagram` | 请求链路、用户操作流程 |
| 功能结构 | `graph TD` | 功能树、菜单结构 |
| 数据流 | `sequenceDiagram` / `flowchart` | 请求/响应链路 |
| 时序关系 | `sequenceDiagram` / `timeline` | 执行链路、事件顺序 |
| 组织关系 | `graph` | 角色关系、集成视图 |




## 通用规范

- **数据库**：PostgreSQL（运营数据，`upstream_llm` + `gateway_instance` 表）+ ClickHouse（请求日志，`request_log` 表），Drizzle ORM 管理迁移
- **数据库迁移**：修改 `backend/src/schema.ts` → `pnpm run db:generate` 生成迁移文件 → 提交到 git → 启动时自动执行
- **Admin API 无认证**：`/api/admin/*` 仅依赖 CORS（`allow_origins=["*"]`）
- **ESLint + Prettier**：各子项目独立配置，`pnpm run lint` 检查，`pnpm run format` 格式化
