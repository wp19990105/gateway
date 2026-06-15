# 部署拓扑

> 日期：2025-06-13
> 关联需求：[gateway-proxy](../requirements/proxy/gateway-proxy.md)

## 1. 架构总览

```
客户端
  │
  ▼
Nginx (:80)  ──→  前端静态文件 (SPA)
  │                /api/*     → backend:8000
  │                /gateway/* → backend:8000 (buffering off，支持 SSE 流式穿透)
  ▼
backend:8000  (Fastify)
  │  ├── /api/admin/*  管理 API（上游 CRUD、实例 CRUD、日志查询）
  │  ├── /gateway/*    反向代理（转发到上游 LLM）
  │  └── /health       健康检查
  │
  ├── PostgreSQL (:5432)  运营数据
  └── ClickHouse (:8123)  请求日志
```

## 2. Docker Compose 服务

| 服务 | 镜像 | 说明 |
|---|---|---|
| `postgres` | postgres:16-alpine | 运营数据库 |
| `clickhouse` | clickhouse/clickhouse-server:26.3-alpine | 日志数据库 |
| `backend` | 本地构建 `./backend` | Fastify API 服务（端口 8000） |
| `frontend` | 本地构建 `./frontend` | Nginx + React SPA（端口 80） |

frontend 容器内嵌 Nginx，负责静态文件托管和 `/api`、`/gateway` 反向代理，不再需要独立 Nginx 服务。

## 3. Nginx 路由规则

| 路径 | 目标 | 特殊配置 |
|---|---|---|
| `/` | 前端静态文件 | SPA fallback |
| `/api/*` | backend:8000 | 标准代理 |
| `/gateway/*` | backend:8000 | `proxy_buffering off`，`proxy_read_timeout 300s`，支持 SSE 流式穿透 |

`/gateway/*` 路径关闭 Nginx 缓冲是必需的——LLM 流式响应通过 `text/event-stream` 逐 chunk 推送，若 Nginx 缓冲会阻塞整个响应直到流结束。

## 4. Nginx 安全配置

| 配置项 | 值 | 说明 |
|---|---|---|
| `client_max_body_size` | 50m | 请求体大小上限 |
| `X-Content-Type-Options` | nosniff | 禁止浏览器 MIME 类型嗅探 |
| `X-Frame-Options` | DENY | 禁止页面被嵌入 frame |
| `X-XSS-Protection` | 1; mode=block | 启用浏览器 XSS 过滤 |
| `Referrer-Policy` | strict-origin-when-cross-origin | 控制 Referer 头传递 |
