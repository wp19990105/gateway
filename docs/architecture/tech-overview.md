# 技术架构总览

> 日期：2026-06-22
> 相关文档：[产品需求总览](../requirements/overview.md)


---

## 1. 系统架构

```mermaid
graph TB
    Client[客户端<br/>用户管理员 / AI 应用 / curl / Playwright]

    subgraph NG["Nginx :80"]
        Static[静态文件代理 / → Frontend]
        APIProxy[管理 API 代理 /api/* → Backend:8000]
        GWProxy[网关代理 /gateway/* → Backend:8000<br/>proxy_buffering off · read_timeout 300s]
    end

    subgraph BE["Backend :8000"]
        Admin["Admin API 模块<br/>upstreams CRUD<br/>instances CRUD<br/>logs 查询"]
        Proxy["代理运行时 (Proxy Runtime)<br/>路由匹配 pathPrefix<br/>认证头替换 fixed / passthrough<br/>URL 路径去重<br/>协议透明 Body 透传<br/>SSE 流式穿透<br/>DNS 瞬断重试"]
        LogW["日志写入器 (Log Writer)<br/>异步写入 ClickHouse<br/>双视角报文捕获<br/>流式响应拼接还原"]
        Proxy --> LogW
    end

    subgraph FE["Frontend (React SPA)"]
        R1["/upstreams → 上游管理"]
        R2["/instances → 实例管理 + 30天请求量"]
        R3["/logs → 日志审计 + 多维筛选"]
        R4["/analysis → 会话分析层级下钻"]
    end

    PG[("PostgreSQL :5432<br/>运营数据<br/>upstream_llm · gateway_instance")]
    CH[("ClickHouse :8123<br/>请求日志<br/>request_log · session_summary")]

    Client -->|页面访问 /| Static --> FE
    Client -->|GET/POST /api/admin/*| APIProxy --> Admin
    Client -->|"POST /gateway/{pathPrefix}/..."| GWProxy --> Proxy
    Admin -->|Drizzle ORM CRUD| PG
    LogW -->|异步写入| CH
```

---

## 2. 功能子系统与代码映射

系统按功能划分为两个子系统，各横跨 frontend 和 backend 两个代码目录：

| 功能子系统 | 职责 | 需求文档 | 技术方案文档 | 测试方案 |
|---|---|---|---|---|
| **反向代理 (Proxy)** | 配置上游/实例 + LLM 请求转发 | `requirements/proxy/` | `tech-specs/proxy/runtime.md` | `test-specs/api/proxy/` + `test-specs/e2e/proxy-*` |
| **日志与可观测 (Observability)** | 日志审计 + 流式还原 + Timeline + 会话聚合 | `requirements/observability/` | `tech-specs/observability/` | `test-specs/api/observability/` + `test-specs/e2e/log-*` |

两个子系统共享同一套基础设施：

| 基础设施 | 职责 | 架构文档 |
|---|---|---|
| **部署与网络** | Nginx 路由、Docker Compose 编排、容器网络 | `architecture/deployment.md` |
| **数据存储** | PostgreSQL（运营 OLTP）+ ClickHouse（日志 OLAP） | `architecture/data-model.md` |
| **前端框架** | React SPA 路由、布局、API 调用封装 | `architecture/frontend-architecture.md` |
| **UI 设计** | 设计令牌、色板、排版、组件规范 | `architecture/ui-design-spec.md` |
| **测试体系** | 分层策略、基础设施、可追溯机制 | `architecture/test-architecture.md` |

### 代码目录到子系统的对应关系

| 代码目录 | 包含的功能子系统组件 |
|---|---|
| `backend/src/routes/admin/upstream.ts` | 反向代理 → 上游管理 API |
| `backend/src/routes/admin/instance.ts` | 反向代理 → 实例管理 API |
| `backend/src/routes/admin/logs.ts` | 可观测 → 日志查询 API |
| `backend/src/proxy/` | 反向代理 → 代理运行时 |
| `backend/src/clickhouse/` | 可观测 → 日志写入 + 查询 |
| `frontend/src/pages/Upstream/` | 反向代理 → 上游管理页面 |
| `frontend/src/pages/Instance/` | 反向代理 → 实例管理页面 |
| `frontend/src/pages/Logs/` | 可观测 → 日志审计 + 分析页面 |
| `e2e/` | 测试 → E2E 全栈测试 |
| `e2e/mock-upstream/` | 测试 → 模拟上游 LLM |

---

## 3. 核心数据流

### 3.1 代理请求链路

```mermaid
sequenceDiagram
    participant Client as 客户端
    participant GW as 后端 (网关)
    participant Upstream as 上游 LLM
    participant CH as ClickHouse

    Client->>GW: POST /gateway/{pathPrefix}/v1/chat/completions
    activate GW
    GW->>GW: 路由匹配 → 认证头替换 → URL 路径去重

    alt 流式请求 (SSE)
        GW->>Upstream: 转发请求 (携带替换后认证头)
        activate Upstream
        Upstream-->>GW: SSE 流式响应 (chunk-by-chunk)
        GW-->>Client: SSE 流式穿透
        deactivate Upstream
        GW-->>CH: 每 chunk 异步写入 (不阻塞响应)
    else 非流式请求
        GW->>Upstream: 转发请求
        activate Upstream
        Upstream-->>GW: 完整响应
        GW-->>Client: 透传响应
        deactivate Upstream
        GW-->>CH: 请求结束后异步写入
    end
    deactivate GW
```

关键约束：
- **日志写入不阻塞代理响应**：请求结束后异步写入 ClickHouse（流式请求在流结束后写入）
- **SSE 流式必须禁用 buffering**：Nginx `proxy_buffering off`，`proxy_read_timeout 300s`
- **协议透明**：请求体 Buffer 透传，不做 JSON 解析——不限制 LLM 协议版本

### 3.2 管理操作链路

```mermaid
sequenceDiagram
    participant FE as 前端页面
    participant API as 后端 API
    participant PG as PostgreSQL

    FE->>API: POST /api/admin/xxx
    activate API
    API->>PG: Drizzle ORM CRUD
    activate PG
    PG-->>API: 查询结果
    deactivate PG
    API-->>FE: 返回结果
    deactivate API
```

### 3.3 测试链路

```mermaid
sequenceDiagram
    participant Runner as 测试运行器
    participant BE as 后端服务
    participant Mock as mock-upstream
    participant DB as 测试数据库

    rect rgb(240, 248, 255)
        note over Runner,DB: E2E 测试
        Runner->>BE: Admin API: 创建上游
        Runner->>BE: Admin API: 创建实例
        Runner->>BE: 代理请求
        BE->>Mock: 转发
        Mock-->>BE: 返回响应
        Runner->>BE: 日志 API: 检查日志
    end

    rect rgb(255, 248, 240)
        note over Runner,BE: 单元测试 (进程内)
        Runner->>BE: 直接调用函数
        Runner->>BE: HTTP 拦截 (mock)
    end
```

> 详细分层策略见 [测试架构总览](test-architecture.md)

---

## 4. 关键设计原则

| 原则 | 决策 | 理由 |
|---|---|---|
| **协议透明** | 请求体 Buffer 透传，不做 JSON 解析 | LLM 协议持续演进，解析会带来版本耦合和性能开销 |
| **异步日志** | 日志写入不阻塞代理响应 | 保证代理延迟不受日志系统影响 |
| **双存储** | PostgreSQL 处理运营 OLTP，ClickHouse 处理日志 OLAP | 两种工作负载特性差异大，单一存储无法兼顾 |
| **无内置认证** | 管理 API 无认证机制，依赖部署层安全 | 适用于内部网络场景，降低复杂度；需部署方自行加固 |
| **DNS 瞬断重试** | 上游 DNS 解析临时失败（EAI_AGAIN）时自动重试 | LLM 提供商 DNS 变更频繁，避免偶发故障造成请求失败 |

---

## 5. 边界与约束

| 维度 | 值 | 说明 |
|---|---|---|
| 最大请求体 | 50 MB | Nginx `client_max_body_size` |
| 上游超时 | 240 秒 | `UPSTREAM_TIMEOUT_MS` 可配置 |
| SSE 读超时 | 300 秒 | Nginx `proxy_read_timeout`，与后端一致 |
| 日志保留期 | 90 天 | ClickHouse 表 TTL |
| 并发连接 | 无内置限制 | 取决于 Nginx worker 数和 backend 实例规格 |
| 认证方式 | `fixed` / `passthrough` | 实例级别配置 |

---

## 6. 技术栈

| 层 | 技术 | 版本 |
|---|---|---|
| 后端运行时 | Node.js + Fastify | Fastify 5 |
| 后端语言 | TypeScript | strict 模式 |
| 前端框架 | React + Ant Design | React 19, Ant Design 6 |
| 前端构建 | Vite | — |
| 运营数据库 | PostgreSQL + Drizzle ORM | PostgreSQL 16 |
| 日志数据库 | ClickHouse | MergeTree 引擎 |
| 部署 | Docker Compose + Nginx | — |
| E2E 测试 | Playwright | — |
| 单元测试 | Vitest | — |
| 包管理 | pnpm | 10.33.2 |
