# 文档索引

## 文档结构维护原则

### 三层模型

| 层级 | 目录 | 职责 | 粒度 |
|---|---|---|---|
| 需求 | `requirements/` | 要做什么 — 功能需求方案 | 按子系统 |
| 方案 | `solutions/` | 怎么实现 — 子系统技术方案、API 设计 | 按子系统 |
| 架构 | `architecture/` | 整体怎么搭 — 系统级、跨子系统的全局设计 | 全局 |
| 规范 | `specs/` | 代码风格、命名约定等约定性文档 | 全局 |
| 决策 | `decisions/` | 技术决策记录（ADR） | 全局 |
| 模板 | `templates/` | 文档模板，供新建文档时拷贝 | — |

### 需求/方案文档的分层（requirements/ + solutions/）

`requirements/` 和 `solutions/` 均按**子系统**组织为子目录，需求→方案一一对应：

```
requirements/proxy/              solutions/proxy/
├── gateway-proxy.md (概要)      └── runtime.md           (代理运行时设计)
├── admin-upstream.md (详细)
└── admin-instance.md (详细)

requirements/observability/      solutions/observability/
├── 流式响应还原方案.md            (待补：执行链路时间线设计)
└── 执行链路重建方案.md

API 接口文档由 Swagger 自动生成 → http://localhost:8000/api/docs
```

- **概要需求文档**：描述该模块的完整范围和边界
- **详细需求文档**：聚焦单个子功能的细节，Claude 执行具体任务时按需加载
- **方案文档**：对应子系统的技术实现方案，Claude 实现功能时按需加载

### 命名约定

| 文档类型 | 命名方式 | 示例 |
|---|---|---|
| 需求文档 | `小写-kebab-case.md` 或 `中文描述.md` | `gateway-proxy.md`、`流式响应还原方案.md` |
| 方案文档 | `小写-kebab-case.md` | `runtime.md` |
| 架构文档 | `小写-kebab-case.md` | `system-overview.md` |
| 技术规范 | `小写-kebab-case.md` | `code-style.md`、`frontend-design.md` |
| ADR | `ADR-NNN-简短描述.md` | `ADR-001-代理请求URL路径去重.md` |
| 模板 | `小写-kebab-case.md` | `architecture.md` |

原则：
- 英文文件名优先，除非中文更直观（如特定方案名称）
- 文件名简洁，不重复目录名中已有的信息

### 文档头信息

每个文档开头应包含状态和日期：

```markdown
# 标题
> 日期：YYYY-MM-DD
> 关联：[其他文档的相对链接]
```




## 需求方案（requirements/）

### 反向代理（proxy/）

| 文档 | 层级 | 简介 | 状态 |
|---|---|---|---|
| [gateway-proxy](requirements/proxy/gateway-proxy.md) | 概要 | 反向代理整体范围、非功能需求、验收标准 | 已实现 |
| ├ [admin-upstream](requirements/proxy/admin-upstream.md) | 详细 | 上游管理页面交互与校验规则 | 已实现 |
| └ [admin-instance](requirements/proxy/admin-instance.md) | 详细 | 网关实例管理页面交互与校验规则 | 已实现 |

### 日志与可观测（observability/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [流式响应还原](requirements/observability/流式响应还原方案.md) | SSE 流式响应动态恢复为非流式协议结构 | 已实现 |
| [执行链路重建](requirements/observability/AI%20应用执行链路重建（Execution%20Timeline）方案.md) | 基于单条日志构建执行时间线可视化 | 已实现 |

### 测试支撑（testing/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [mock-upstream](requirements/testing/mock_req.md) | Mock LLM 服务技术规格，配合 E2E 测试使用 | 已实现 |

## 技术方案（solutions/）

API 接口文档由 `@fastify/swagger` 自动生成，启动后端后访问 `http://localhost:8000/api/docs`。

### 反向代理（proxy/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [runtime](solutions/proxy/runtime.md) | 代理运行时：请求流程、路由匹配、URL 构造、认证、响应处理、错误码 | 已实现 |

### 日志与可观测（observability/）

暂无独立方案文档（执行链路时间线设计待补）。

## 架构设计（architecture/）

全局性、跨子系统的系统级设计：

| 文件 | 简介 | 状态 |
|---|---|---|
| [system-overview](architecture/system-overview.md) | 系统架构总览：架构图、子系统导航、关键设计原则 | 草稿 |
| [deployment](architecture/deployment.md) | 部署拓扑：Nginx 路由规则、Docker Compose 服务、容器网络 | 草稿 |
| [data-model](architecture/data-model.md) | 数据模型：PostgreSQL 运营表 + ClickHouse 日志表 + 物化视图 | 草稿 |
| [frontend-architecture](architecture/frontend-architecture.md) | 前端架构：React SPA、路由、布局、API 调用方式 | 草稿 |

## 技术规范（specs/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [code-style](specs/code-style.md) | TypeScript 代码风格、命名约定、文件组织规范 | 定稿 |
| [frontend-design](specs/frontend-design.md) | 前端页面组件、路由、API 调用规范 | 定稿 |
| [Design](specs/Design.md) | Ant Design 6.0 UI 设计 Token 规范（半成品） | 草稿 |

## 技术决策（decisions/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [ADR-001](decisions/ADR-001-代理请求URL路径去重.md) | 代理转发 URL 拼接时自动去除 baseUrl 与请求路径的重叠部分 | 已采纳 |

## 临时文件

| 文件 | 简介 |
|---|---|
| [tmp](tmp.md) | 临时问题描述，通过 @ 引用供 Claude 使用 |

## 模板（templates/）

新建文档时从 `templates/` 拷贝对应模板：

| 模板 | 适用场景 |
|---|---|
| [architecture](templates/architecture.md) | 架构设计文档 |
