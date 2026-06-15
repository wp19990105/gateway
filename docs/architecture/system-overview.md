# 系统架构总览

> 日期：2025-06-13

## 1. 系统定位

LLM 网关 — 在 AI 应用和上游 LLM 提供商之间转发请求，记录全量流量到 ClickHouse，提供管理面板配置上游和网关实例。

## 2. 架构总览

```
客户端 → Nginx(:80) → 前端静态文件
                    → /api/*     → backend:8000
                    → /gateway/* → backend:8000 (SSE 流式穿透)

backend:8000 → Fastify
  ├── /api/admin/*  管理 API
  ├── /gateway/*    LLM 反向代理
  └── /health       健康检查

数据层: PostgreSQL（运营数据）+ ClickHouse（请求日志）
```

## 3. 技术子系统

| 子系统 | 文档 | 简介 |
|---|---|---|
| 部署拓扑 | [deployment](deployment.md) | Nginx 路由规则、Docker Compose 服务、容器网络 |
| 数据模型 | [data-model](data-model.md) | PostgreSQL 运营表 + ClickHouse 日志表 + 物化视图 |
| 前端架构 | [frontend-architecture](frontend-architecture.md) | React SPA、路由、布局、API 调用方式 |
| 反向代理 | [runtime](../tech-specs/proxy/runtime.md) | 请求流程、路由匹配、认证、上游/实例配置管理，API 文档见 `/api/docs` |
| 可观测性 | API 文档见 `/api/docs` | 日志查询、会话分析 |

## 4. 关键设计原则

- **协议透明**：请求体 Buffer 透传，不做 JSON 解析。详见 [代理运行时](../tech-specs/proxy/runtime.md)
- **异步日志**：日志写入不阻塞代理响应。详见 [代理运行时](../tech-specs/proxy/runtime.md) §7
- **双存储**：PostgreSQL 处理运营 OLTP，ClickHouse 处理日志 OLAP。详见 [data-model](data-model.md) §1
- **无内置认证**：管理 API 依赖部署层安全（所有 `/api/admin/*` 路由无认证机制）
