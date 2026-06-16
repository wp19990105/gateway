# 技术架构总览

> 日期：2025-06-16

## 1. 系统定位

LLM 网关 — 在 AI 应用和上游 LLM 提供商之间转发请求，记录全量流量到 ClickHouse，提供管理面板配置上游和网关实例。

## 2. 架构总览

```
客户端 → Nginx(:80) → 前端静态文件
                    → /api/*     → backend:8000
                    → /gateway/* → backend:8000（SSE 流式穿透，buffering off）

backend:8000 → Fastify
  ├── /api/admin/*  管理 API
  ├── /gateway/*    LLM 反向代理
  └── /health       健康检查

数据层: PostgreSQL（运营数据）+ ClickHouse（请求日志）
```

## 3. 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Node.js + Fastify + TypeScript |
| 前端 | React + Ant Design + Vite |
| 运营数据库 | PostgreSQL + Drizzle ORM |
| 日志数据库 | ClickHouse |
| 部署 | Docker Compose，Nginx 反向代理 |
| 测试 | Playwright (E2E) + Vitest (单元测试) |

## 4. 子系统

| 子系统 | 说明 | 详细文档 |
|---|---|---|
| 部署拓扑 | Nginx 路由、Docker Compose 服务编排、容器网络 | [deployment](deployment.md) |
| 数据模型 | PostgreSQL 运营表 + ClickHouse 日志表 + 物化视图 | [data-model](data-model.md) |
| 前端架构 | React SPA、路由、布局、API 调用方式 | [frontend-architecture](frontend-architecture.md) |
| 反向代理 | 请求流程、路由匹配、认证替换、错误处理、上游/实例管理 | [runtime](../tech-specs/proxy/runtime.md) |
| 可观测性 | 日志查询、流式还原、执行链路、会话分析 | [tech-specs/observability/](../tech-specs/observability/) |

API 接口文档由 `@fastify/swagger` 自动生成，启动后端后访问 `http://localhost/api/docs`。

## 5. 关键设计原则

- **协议透明**：请求体 Buffer 透传，不做 JSON 解析
- **异步日志**：日志写入不阻塞代理响应
- **双存储**：PostgreSQL 处理运营 OLTP，ClickHouse 处理日志 OLAP
- **无内置认证**：管理 API 依赖部署层安全（所有 `/api/admin/*` 路由无认证机制）
