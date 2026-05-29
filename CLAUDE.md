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

## 通用规范

- **TypeScript 严格模式**：所有子项目 `tsconfig.json` 均启用 `strict: true`
- **ESLint + Prettier**：各子项目独立配置，`pnpm run lint` 检查，`pnpm run format` 格式化
- **环境变量**：通过根目录 `.env` 统一管理，docker-compose 负责注入容器
- **数据库**：PostgreSQL（运营数据）+ ClickHouse（请求日志），Drizzle ORM 管理迁移
