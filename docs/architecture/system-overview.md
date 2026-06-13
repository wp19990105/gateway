# 系统架构总览

> 日期：2025-06-11

## 1. 系统定位

LLM 网关系统 — 一个反向代理，核心职责：

- 在 AI 应用和上游 LLM 提供商之间转发请求
- 记录所有请求/响应流量到 ClickHouse 用于审计和分析
- 提供管理面板配置上游和网关实例，查询历史日志

## 2. 部署拓扑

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
  ├── PostgreSQL (:5432)  运营数据（upstream_llm、gateway_instance）
  └── ClickHouse (:8123)  请求日志（request_log，MergeTree）
```

Docker Compose 服务：

| 服务 | 镜像 | 说明 |
|---|---|---|
| `postgres` | postgres:16-alpine | 运营数据库 |
| `clickhouse` | clickhouse/clickhouse-server:26.3-alpine | 日志数据库 |
| `backend` | 本地构建 `./backend` | Fastify API 服务（端口 8000） |
| `frontend` | 本地构建 `./frontend` | Nginx + React SPA（端口 80） |

frontend 容器内嵌 Nginx，负责静态文件托管和 `/api`、`/gateway` 反向代理，不再需要独立 Nginx 服务。

## 3. 请求链路

### 3.1 代理请求流程

```
AI 应用 ──POST /gateway/{instanceId}/v1/chat/completions──→ 网关 backend
  │
  ├── 1. 根据 instanceId（pathPrefix）查找 gateway_instance
  │      JOIN upstream_llm 获取上游配置
  │
  ├── 2. 认证处理（auth_mode）
  │      • fixed:      网关替换为数据库中的 upstream.api_key
  │      • passthrough: 原样转发客户端的认证头
  │
  ├── 3. 构造目标 URL = upstream.baseUrl + 剩余路径（兼容V1去重逻辑） + query string
  │      转发请求体为原始 Buffer（不做 JSON 解析，保持协议透明）
  │
  ├── 4. 根据 Content-Type 分流处理响应
  │      • text/event-stream → 流式透传（reply.raw.write），收集所有 chunk
  │      • 其他               → 完整读取后返回
  │
  └── 5. 无论成功/失败，异步写入 request_log 到 ClickHouse
         • 记录原始请求行/头/体、响应行/头/体、耗时、错误信息
         • 区分 caller 视角和 upstream 视角的 HTTP 行
```

### 3.2 超时与错误处理

- 上游请求超时：`UPSTREAM_TIMEOUT_MS`（默认 240s），超时返回 504
- 上游连接失败：返回 502
- 实例未找到：返回 502（同时记录日志）
- 所有错误均写入 ClickHouse 的 `error_msg` 字段

## 4. 数据模型

### 4.1 PostgreSQL（运营数据）

**upstream_llm** — 上游 LLM 提供商配置：

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | |
| name | varchar | 显示名称 |
| protocol | varchar(20) | `openai` / `anthropic` |
| base_url | varchar | 上游 API 地址 |
| api_key | varchar | 认证密钥 |
| created_at / updated_at | timestamptz | |

**gateway_instance** — 网关实例（一个上游可有多个实例）：

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | |
| name | varchar | 显示名称 |
| upstream_id | uuid FK → upstream_llm | 关联上游 |
| auth_mode | varchar(20) | `fixed` / `passthrough` |
| path_prefix | varchar UNIQUE | 代理路径前缀，即 instanceId |
| analysis_config | jsonb | 分析开关配置（enabled, sessionHeaderName） |
| created_at / updated_at | timestamptz | |

### 4.2 ClickHouse（日志数据）

**request_log** — MergeTree 引擎，排序键 `(timestamp, instance_id)`，TTL `timestamp + INTERVAL 90 DAY`：

| 字段 | 类型 | 说明 |
|---|---|---|
| timestamp | DateTime64(3) | 请求时间戳（毫秒精度） |
| instance_id | String | 网关实例 ID |
| instance_name | String | 网关实例名称 |
| upstream_id | String | 上游 ID |
| upstream_name | String | 上游LLM名称 |
| method | String | HTTP 方法 |
| path | String | 请求路径 |
| request_body | String | 请求体 |
| response_body | String | 响应体 |
| status_code | UInt16 | HTTP 状态码 |
| latency_ms | UInt32 | 请求耗时（毫秒） |
| client_ip | String | 客户端 IP |
| error_msg | String | 错误信息 |
| request_headers | String | 原始请求头 |
| caller_request_headers | String | 调用方请求头 |
| response_headers | String | 响应头 |
| caller_request_line | String | 调用方 HTTP 请求行 |
| upstream_request_line | String | 上游 HTTP 请求行 |
| upstream_response_line | String | 上游 HTTP 响应行 |
| caller_response_line | String | 调用方 HTTP 响应行 |
| request_id | String | 请求唯一标识（UUID） |
| protocol | String | 协议类型（openai / anthropic） |
| model | String | 模型名称 |
| stream | UInt8 | 是否流式请求（0/1） |
| session_id | String | 会话 ID（从请求头解析） |

**session_summary** — AggregatingMergeTree，按 `(instance_id, session_id)` 聚合，通过物化视图 `session_summary_mv` 自动填充：

| 字段 | 类型 | 说明 |
|---|---|---|
| session_id | String | 会话 ID |
| instance_id | String | 网关实例 ID |
| instance_name | AggregateFunction(any, String) | 网关实例名称 |
| request_count | AggregateFunction(count) | 请求计数 |
| first_request_at | AggregateFunction(min, DateTime64(3)) | 首次请求时间 |
| last_request_at | AggregateFunction(max, DateTime64(3)) | 末次请求时间 |

## 5. 管理 API 面

所有接口挂载于 `/api/admin`，无认证。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET/POST | `/upstreams` | 上游列表 / 新增 |
| GET/PUT/DELETE | `/upstreams/:id` | 上游 CRUD |
| GET/POST | `/instances` | 实例列表 / 新增 |
| GET/PUT/DELETE | `/instances/:id` | 实例 CRUD |
| GET | `/logs` | 日志列表（分页，含多维过滤） |
| GET | `/logs/:requestId?timeline=true` | 日志详情 + 执行链路 |
| GET | `/instances/:id/analysis/sessions` | 按实例查询 session 汇总 |
| GET | `/analysis/sessions/requests` | 按 session 查询请求列表 |

## 6. 前端架构

React 18 SPA，Ant Design 6.0 + React Router v6：

| 页面 | 路由 | 功能 |
|---|---|---|
| LLM管理 | `/upstreams` | 上游 CRUD 表格 |
| 网关实例 | `/instances` | 实例 CRUD 表格 + 30 天请求统计 |
| 日志审计 | `/logs` | 请求日志多维筛选 + 分页查询 |
| 日志分析 | `/analysis` | 按实例→session→请求的层级分析视图 |

布局：左侧可折叠导航（232px/64px）+ 右侧内容区。API 调用封装于 `services/api.ts`，`baseURL=/api/admin`，依赖 Nginx 反向代理转发到 backend。

## 7. 关键设计决策

| 决策 | 理由 |
|---|---|
| 请求体保持 Buffer 透传 | 不做 JSON 解析，保持协议透明，避免 SSE chunk 被破坏 |
| 日志异步写入 | 不阻塞代理响应路径，Insert 失败仅记录错误不影响请求 |
| PostgreSQL + ClickHouse 双存储 | PG 处理 OLTP 运营数据，CH 处理 OLAP 日志分析，各取所长 |
| session 通过请求头解析 | 不依赖应用额外埋点，基于网关日志重建 session 关联 |
| 无内置 API 认证 | 管理接口无鉴权，依赖部署层（内网/VPN）安全 |
