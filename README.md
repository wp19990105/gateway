# LLM 网关系统

一个反向代理网关，在客户端和上游 LLM 提供商（OpenAI 兼容、Anthropic 兼容）之间转发请求，并将所有请求/响应流量记录到 ClickHouse 用于可观测性。

## 功能特性

- **多协议支持** — 兼容 OpenAI 和 Anthropic API 协议
- **灵活认证** — 支持固定 API Key（`fixed`）和客户端密钥透传（`passthrough`）两种模式
- **流式响应** — 完整支持 SSE（Server-Sent Events）流式传输
- **请求日志** — 所有代理流量实时写入 ClickHouse，包含请求体、响应体、延迟、状态码等
- **可视化管理** — Web 管理界面，支持上游配置和网关实例的 CRUD 操作
- **Docker 部署** — 一键启动全栈服务（PostgreSQL + ClickHouse + 后端 + 前端）

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端框架 | Fastify 5 + TypeScript |
| 前端框架 | React 19 + Vite + TypeScript |
| UI 组件库 | Ant Design 6 |
| ORM | Drizzle ORM |
| 运营数据库 | PostgreSQL 16 |
| 日志数据库 | ClickHouse |
| 单元测试 | Vitest |
| E2E 测试 | Playwright |
| 代码规范 | ESLint + Prettier |
| 部署 | Docker Compose + Nginx |

## 快速开始

### 前置要求

- Node.js >= 18
- pnpm
- Docker 和 Docker Compose

### Docker Compose 一键部署

```bash
# 复制环境变量配置
cp .env.example .env
# 按需修改 .env 中的密码

# 启动所有服务
docker compose up -d
```

启动后访问 `http://localhost` 打开管理界面。

### 本地开发

**后端**（端口 8000，tsx watch 热重载）：

```bash
cd backend
pnpm install
pnpm run dev
```

**前端**（端口 3000，Vite 开发服务器）：

```bash
cd frontend
pnpm install
pnpm run dev
```

前端开发服务器会将 `/api` 和 `/gateway` 请求代理到 `localhost:8000`。

**运行测试**：

```bash
# 启动测试数据库
docker compose -f docker-compose.test.yml up -d

# 后端测试
cd backend
pnpm run test           # 单次运行
pnpm run test:watch     # watch 模式

# 前端测试
cd frontend
pnpm run test           # 单次运行
pnpm run test:watch     # watch 模式

# 关闭测试数据库
docker compose -f docker-compose.test.yml down
```

**代码检查与格式化**：

```bash
# 后端
cd backend
pnpm run lint           # ESLint 检查
pnpm run format         # Prettier 格式化

# 前端
cd frontend
pnpm run lint           # ESLint 检查
pnpm run format         # Prettier 格式化
```

**E2E 测试**（Playwright）：

```bash
# 完整运行（构建、启动所有服务、运行测试）
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 仅运行 API 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=api

# 仅运行 UI 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

## 架构

```
客户端 → Nginx(:80) → 前端静态文件（React SPA）
                    → /api/*      → backend:8000（管理 API）
                    → /gateway/*  → backend:8000（LLM 代理，关闭缓冲以支持流式）

backend:8000 → Fastify
  ├── /api/admin/*  — 上游和实例 CRUD，日志查询
  ├── /gateway/*    — LLM 反向代理，转发到上游
  └── /health       — 健康检查
```

### 代理流程

1. 客户端发送请求到 `/gateway/{pathPrefix}/...`
2. 代理根据 `path_prefix` 查找对应的网关实例和上游配置
3. 根据 `auth_mode` 决定认证方式（固定密钥或透传）
4. 构造目标 URL 并转发请求到上游 LLM
5. 将完整事务（请求体、响应体、头部、状态码、延迟）记录到 ClickHouse
6. 将上游响应返回给客户端

### 后端分层

| 文件 | 职责 |
|------|------|
| `index.ts` | Fastify 入口，注册路由和插件，管理生命周期 |
| `config.ts` | 环境变量配置 |
| `db.ts` | PostgreSQL 连接池 + Drizzle ORM 初始化，自动建表 |
| `schema.ts` | Drizzle 表定义和 TypeScript 类型 |
| `validation.ts` | Zod 请求校验 |
| `routes/admin.ts` | Admin REST API |
| `routes/proxy.ts` | 核心代理逻辑 |
| `clickhouse.ts` | ClickHouse 客户端，日志写入和查询 |

### 前端页面

| 页面 | 路由 | 功能 |
|------|------|------|
| 上游 LLM 配置 | `/upstreams` | 管理上游 LLM 提供商 |
| 网关实例管理 | `/instances` | 管理网关实例，查看访问 URL |
| 请求日志 | `/logs` | 查询和过滤代理请求日志 |

## API 端点

### Admin API（`/api/admin`）

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/upstreams` | 创建上游 LLM 配置 |
| `GET` | `/upstreams` | 获取所有上游配置 |
| `GET` | `/upstreams/:id` | 获取单个上游配置 |
| `PUT` | `/upstreams/:id` | 更新上游配置 |
| `DELETE` | `/upstreams/:id` | 删除上游配置 |
| `POST` | `/instances` | 创建网关实例 |
| `GET` | `/instances` | 获取所有网关实例 |
| `GET` | `/instances/:id` | 获取单个网关实例 |
| `PUT` | `/instances/:id` | 更新网关实例 |
| `DELETE` | `/instances/:id` | 删除网关实例 |
| `GET` | `/logs` | 查询请求日志（支持分页和过滤） |

### 代理端点（`/gateway`）

| 方法 | 路径 | 说明 |
|------|------|------|
| `ALL` | `/:instanceId/*` | 代理请求到对应的上游 LLM |

## 配置参考

所有配置通过环境变量设置，默认值适用于 Docker Compose 部署。

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `POSTGRES_HOST` | `postgres` | PostgreSQL 主机 |
| `POSTGRES_PORT` | `5432` | PostgreSQL 端口 |
| `POSTGRES_DB` | `llmgateway` | PostgreSQL 数据库名 |
| `POSTGRES_USER` | `llmgateway` | PostgreSQL 用户名 |
| `POSTGRES_PASSWORD` | `123456` | PostgreSQL 密码 |
| `CLICKHOUSE_HOST` | `clickhouse` | ClickHouse 主机 |
| `CLICKHOUSE_PORT` | `8123` | ClickHouse HTTP 端口 |
| `CLICKHOUSE_DB` | `default` | ClickHouse 数据库名 |
| `CLICKHOUSE_USER` | `default` | ClickHouse 用户名 |
| `CLICKHOUSE_PASSWORD` | `123456` | ClickHouse 密码 |
| `GATEWAY_BASE_PATH` | `/gateway` | 代理路由前缀 |

## 项目结构

```
gateway/
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   │   ├── admin.ts          # Admin API 路由
│   │   │   └── proxy.ts          # LLM 代理路由
│   │   ├── clickhouse.ts         # ClickHouse 客户端
│   │   ├── config.ts             # 环境配置
│   │   ├── db.ts                 # PostgreSQL + Drizzle 初始化
│   │   ├── index.ts              # Fastify 入口
│   │   ├── schema.ts             # 数据库表定义
│   │   └── validation.ts         # Zod 校验
│   ├── __tests__/                # 后端测试
│   │   ├── routes/
│   │   │   ├── admin.test.ts
│   │   │   └── proxy.test.ts
│   │   ├── helpers.ts
│   │   └── setup.ts
│   ├── Dockerfile
│   ├── eslint.config.js          # ESLint 配置
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── UpstreamPage.tsx   # 上游配置页
│   │   │   ├── InstancePage.tsx   # 网关实例页
│   │   │   └── LogPage.tsx        # 请求日志页
│   │   ├── services/
│   │   │   └── api.ts            # Axios API 客户端
│   │   ├── types/
│   │   │   └── index.ts          # TypeScript 类型定义
│   │   ├── App.tsx               # 根组件和路由
│   │   └── index.tsx             # React 入口
│   ├── __tests__/                # 前端测试
│   ├── Dockerfile
│   ├── nginx.conf                # 生产环境 Nginx 配置
│   ├── eslint.config.js          # ESLint 配置
│   ├── vitest.config.ts          # Vitest 配置
│   ├── package.json
│   └── vite.config.js
├── e2e/                          # Playwright E2E 测试
│   ├── tests/
│   │   ├── api/                  # API 测试用例
│   │   └── ui/                   # UI 测试用例
│   ├── helpers/                  # 测试辅助工具
│   ├── fixtures/                 # 测试数据
│   ├── mock-upstream/            # 模拟上游服务器
│   └── playwright.config.ts
├── docs/                         # 项目文档
├── .env.example                  # 环境变量模板
├── docker-compose.yml            # Docker Compose 编排
├── docker-compose.test.yml       # 测试数据库编排
├── docker-compose.e2e.yml        # E2E 测试编排
└── CLAUDE.md                     # AI 助手指南
```
