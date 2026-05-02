# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

LLM 网关系统 — 一个反向代理，在客户端和上游 LLM 提供商（OpenAI 兼容、Anthropic 兼容）之间转发请求，并记录所有流量到 ClickHouse。

## 常用命令

### 后端（Python FastAPI）

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 前端（React + Vite + TypeScript）

```bash
cd frontend
pnpm install
pnpm run dev        # 开发服务器，端口 3000，/api 和 /gateway 代理到 localhost:8000
pnpm run build      # 生产构建到 dist/
```

### Docker Compose（全栈）

```bash
docker compose up -d              # 启动所有服务（postgres, clickhouse, backend, frontend）
docker compose up -d --build      # 重新构建并启动
docker compose logs -f backend    # 查看后端日志
```

### 无测试、无 lint

项目当前没有配置测试框架或 lint 工具。

## 架构

```
客户端 → Nginx(:80) → 前端静态文件
                    → /api/* 代理到 backend:8000
                    → /gateway/* 代理到 backend:8000（流式传输，buffering off）

backend:8000 → FastAPI
  ├── /api/admin/*  (admin_router)   — CRUD 管理上游和实例，查询日志
  ├── /gateway/*    (proxy_router)   — LLM 反向代理，转发到上游
  └── /health                        — 健康检查
```

### 后端分层 (`backend/app/`)

| 文件 | 职责 |
|---|---|
| `main.py` | FastAPI 应用入口，lifespan 管理 DB 初始化和 ClickHouse 连接 |
| `config.py` | pydantic-settings 配置，从环境变量/.env 读取 |
| `database.py` | SQLAlchemy async engine + session，启动时自动建表 |
| `models.py` | SQLAlchemy ORM 模型：`UpstreamLLM`、`GatewayInstance` |
| `schemas.py` | Pydantic 请求/响应 schema |
| `api_admin.py` | Admin REST API（CRUD upstreams、instances、logs） |
| `proxy.py` | 核心代理逻辑：根据 instance 配置将请求转发到上游 LLM |
| `crud_upstream.py` | `UpstreamCRUD` 静态方法类 |
| `crud_instance.py` | `InstanceCRUD` 静态方法类 |
| `clickhouse_client.py` | `ClickHouseManager`：连接管理 + 插入/查询 request_log 表 |
| `logger.py` | logging 配置（未被 main.py 调用，日志依赖默认行为） |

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

- `fixed`：网关用数据库中存储的 `upstream.api_key` 替换请求的 `Authorization` 头
- `passthrough`：原样转发客户端的 `Authorization` 头到上游

## 重要注意事项

- **环境变量映射**：docker-compose.yml 中的变量名（如 `BACKEND_POSTGRES_HOST`）和 config.py 中的字段名（`postgres_host`）之间存在命名差异。pydantic-settings 直接从环境变量读取字段名，所以容器内环境变量必须与字段名完全匹配。务必保持两者一致。
- **Admin API 无认证**：`/api/admin/*` 路由没有任何认证机制，仅依赖 CORS（allow_origins=["*"]）。
- **前端 API base URL 硬编码**：`api.ts` 中 baseURL 写死为 `/api/admin`，依赖 Vite 开发代理或 nginx 生产代理转发到后端。
- **TypeScript 严格模式**：`tsconfig.json` 启用 `strict: true`，不生成输出文件（`noEmit: true`），由 Vite 内置 esbuild 处理编译。
