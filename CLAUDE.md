# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

LLM 网关系统 — 一个反向代理，在客户端和上游 LLM 提供商（OpenAI 兼容、Anthropic 兼容）之间转发请求，并记录所有流量到 ClickHouse。

## 子项目

| 目录 | 职责 | 详情 |
|---|---|---|
| `backend/` | Fastify API 服务（端口 8000） | [backend/CLAUDE.md](backend/CLAUDE.md) |
| `frontend/` | React + Vite 管理面板（端口 3000） | [frontend/CLAUDE.md](frontend/CLAUDE.md) |
| `e2e/` | Playwright E2E 测试 | [e2e/CLAUDE.md](e2e/CLAUDE.md) |
| `e2e/mock-upstream/` | 模拟上游 LLM 服务器（端口 8090） | [e2e/mock-upstream/CLAUDE.md](e2e/mock-upstream/CLAUDE.md) |

各子项目均为独立项目（各自有 `package.json`），所有子项目均使用 **pnpm**。

## Docker Compose

| 文件 | 用途 | 服务 |
|---|---|---|
| `docker-compose.yml` | 主开发环境 | postgres, clickhouse, backend, frontend |
| `docker-compose.test.yml` | 单元测试数据库 | test-postgres (5433), test-clickhouse (8124) |
| `docker-compose.e2e.yml` | E2E 全栈测试 | test-postgres, test-clickhouse, mock-upstream, backend, frontend, playwright |

```bash
docker compose up -d              # 启动开发环境
docker compose -f docker-compose.test.yml up -d   # 启动测试数据库
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright  # E2E
```

测试数据库启动后可运行单元测试：
```bash
cd backend && pnpm run test
cd frontend && pnpm run test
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

## Docs-as-Code（项目文档）

本项目采用 **Docs-as-Code** 理念：文档与代码同等对待——版本化、随代码同步更新、通过 PR 评审。**改了代码就要检查关联文档是否需要同步更新**，不将文档变更留到"以后再说"。该理念的关键行为是：任何代码 PR 都应附带相应的文档变更，就像测试一样。

[docs/](docs/) 按 需求→技术方案→测试方案→架构→决策 五层组织，Claude 执行任务时按需加载，不要全量读取。入口文件 [docs/docs-guide.md](docs/docs-guide.md) 包含完整维护规范与索引。

**API 接口文档**由 `@fastify/swagger` 自动生成 → `http://localhost/api/docs`，无需手动维护。

### Skill 体系

文档维护以 **Skill 为主、手动编辑为辅**，各 Skill 覆盖文档生命周期的不同阶段


### 文档目录

| 目录 | 用途 | 何时加载 |
|---|---|---|
| `docs/requirements/proxy/` | 反向代理需求（概要+详细） | 修改代理路由、认证、转发逻辑时，按需加载子文档 |
| `docs/requirements/observability/` | 日志与可观测需求 | 修改日志解析、timeline、分析页面时 |
| `docs/requirements/testing/` | Mock 服务需求 | 修改 mock 服务、E2E 测试时 |
| `docs/requirements/features/` | 新功能需求（临时） | 开发新 feature 时加载对应 feat-xxx.md |
| `docs/tech-specs/proxy/` | 反向代理技术方案 | 修改代理转发、认证、错误处理、上游/实例管理 API 时 |
| `docs/tech-specs/observability/` | 可观测性技术方案 | 修改日志查询、会话分析 API 时 |
| `docs/tech-specs/features/` | 新功能技术方案（临时） | 开发新 feature 时加载对应 feat-xxx.md |
| `docs/test-specs/e2e/` | E2E 测试场景 | 编写端到端测试时 |
| `docs/test-specs/api/` | API 测试用例 | 编写 API 测试时 |
| `docs/test-specs/features/` | 新功能测试方案（临时） | 开发新 feature 时加载对应 feat-xxx.md |
| `docs/architecture/` | 产品说明、技术架构、部署、数据模型、前端架构、UI 设计规范、测试架构 | 理解产品全貌、整体部署、数据模型、前端架构、UI 一致性、测试策略时 |
| `docs/decisions/` | 技术决策记录（ADR） | 需要了解历史决策时 |


## 通用规范

- **TypeScript 严格模式**：所有子项目 `tsconfig.json` 均启用 `strict: true`
- **ESLint + Prettier**：各子项目独立配置，`pnpm run lint` 检查，`pnpm run format` 格式化
- **环境变量**：通过根目录 `.env` 统一管理，docker-compose 负责注入容器
- **数据库**：PostgreSQL（运营数据）+ ClickHouse（请求日志），Drizzle ORM 管理迁移
