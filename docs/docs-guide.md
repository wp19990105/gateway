# 文档索引

> **维护说明：** 本文件中的索引表由各个 skill（feature / requirement / tech-specs / test-specs / adr）自动维护，尽可能减少手动编辑。文档结构原则（五层模型、命名约定、目录组织）是本知识的唯一事实来源，各 skill 通过引用本文件获取这些规则，不在各自 SKILL.md 中重复定义。

## 文档结构维护原则

### 五层模型

| 层级 | 目录 | 职责 | 粒度 |
|---|---|---|---|
| 需求 | `requirements/` | 要做什么 — 功能需求方案 | 按子系统 |
| 技术方案 | `tech-specs/` | 怎么实现 — 子系统技术方案、API 设计 | 按子系统 |
| 测试方案 | `test-specs/` | 怎么验证 — E2E 场景、API 测试用例 | API 按子系统 / E2E 按场景 |
| 整体架构 | `architecture/` | 整体怎么搭 — 系统级、跨子系统的全局设计 | 全局 |
| 决策 | `decisions/` | 技术决策记录（ADR） | 全局 |

### 需求/技术方案/测试方案 文档的分层

设计阶段的跨子系统功能在 `docs/features/` 集中管理（一个 feature 一个文件，包含需求+方案+测试），开发完成合回子系统后删除。

已合入子系统的文档：`requirements/`、`tech-specs/`、`test-specs/` 均按**子系统**组织为子目录。需求、技术方案按子系统对应（文件数量不强求 1:1：详细需求可能合并到一个方案实现，也可能一个需求点拆分为多个技术方案），测试方案追加验证：

```
requirements/proxy/              tech-specs/proxy/              test-specs/api/proxy/
├── gateway-proxy.md (概要)      └── runtime.md               └── (API 测试用例)
├── admin-upstream.md (详细)
└── admin-instance.md (详细)

requirements/observability/      tech-specs/observability/
├── overview.md (概要)           ├── log-audit.md
├── log-audit.md (详细)          ├── stream-reconstruction.md
└── session-analysis.md (详细)   ├── execution-timeline.md
                                 └── session-analysis.md
```

- **概要需求文档**：描述该模块的完整范围和边界
- **详细需求文档**：聚焦单个子功能的细节，Claude 执行具体任务时按需加载
- **技术方案文档**：对应子系统的技术实现方案，Claude 实现功能时按需加载
- **测试方案文档**：E2E 测试场景和 API 测试用例，Claude 编写测试时按需加载

API 接口文档由 Swagger 自动生成 → http://localhost/api/docs


### Feature 设计文档

设计阶段的跨子系统临时文档，一个文件包含需求、技术方案和测试方案。由 `feature` skill 统一管理。

```
docs/features/
└── feat-xxx.md     ← 一个文件包含需求+技术方案+测试方案
```

Feature 文档在设计阶段使用，开发完成上线前合回（merge-back）到各子系统文档后删除。

### 命名约定

#### 文件命名规则

| 文档类型 | 命名方式 | 示例 |
|---|---|---|
| 需求、技术方案、测试方案、架构文档 | `小写-kebab-case.md` | `gateway-proxy.md`|
| ADR | `ADR-NNN-简短描述.md` | `ADR-001-代理请求URL路径去重.md` |
| Feature 设计文档 | `小写-kebab-case.md` | `feat-multi-provider.md` |

#### 命名约束

- **全小写字母**（`a-z`），禁止大写字母（PascalCase / camelCase）
- **连字符分隔**（`-` / kebab-case），禁止下划线（`_`）
- **英文优先**：文件名用英文，中文仅允许在 ADR 简短描述中出现
- **简洁不冗余**：文件名不重复父目录名中已有的信息（如 `proxy/runtime.md`，不写 `proxy/proxy-runtime.md`）
- **扩展名**：一律 `.md`

#### 目录命名规则

- 目录名同样使用**小写 kebab-case**（如 `observability/`、`stream-reconstruction/`）
- 按子系统建目录，需求/技术方案按子系统对应（文件数量不强求 1:1）
- `test-specs/e2e/` 不按子系统建目录，E2E 场景天然跨子系统

## 架构设计（architecture/）

全局性、跨子系统的系统级设计：

### 产品与技术

| 文件 | 简介 | 状态 |
|---|---|---|
| [tech-overview](architecture/tech-overview.md) | 技术架构总览：架构图、子系统映射、核心数据流、关键设计约束 | 修订 |
| [deployment](architecture/deployment.md) | 部署拓扑：Nginx 路由规则、Docker Compose 服务、容器网络 | 草稿 |
| [data-model](architecture/data-model.md) | 数据模型：PostgreSQL 运营表 + ClickHouse 日志表 + 物化视图 | 草稿 |
| [frontend-architecture](architecture/frontend-architecture.md) | 前端架构：React SPA、路由、布局、API 调用方式 | 草稿 |
| [ui-design-spec](architecture/ui-design-spec.md) | UI 设计规范：设计令牌、色板、排版、组件约定、文案规范 | 草稿 |

### 测试架构

| 文件 | 简介 | 状态 |
|---|---|---|
| [test-architecture](architecture/test-architecture.md) | 测试架构总览：分层策略、基础设施、可追溯映射 | 草稿 |


## Feature 设计文档（features/）

设计阶段的跨子系统临时文档，一个文件包含需求（WHAT/WHY）、技术方案（HOW）、测试方案（怎么验证）。开发完成上线前合回（merge-back）到各子系统文档后删除。

| 文件 | 简介 | 状态 |
|---|---|---|
| &lt;!-- 由 feature skill 自动维护，新增/完成合回后均需同步更新 --&gt; | | |

---

## 需求方案（requirements/）

### 全局

| 文件 | 简介 | 状态 |
|---|---|---|
| [overview](requirements/overview.md) | 产品需求总览：需求背景、产品定位、用户角色与场景、业务流程、功能结构、设计原则、系统集成视图、产品边界（产品视角，不含技术实现） | 修订 |

### 反向代理（proxy/）

| 文档 | 层级 | 简介 | 状态 |
|---|---|---|---|
| [gateway-proxy](requirements/proxy/gateway-proxy.md) | 概要 | 反向代理整体范围、非功能需求、验收标准 | 已实现 |
| ├ [admin-upstream](requirements/proxy/admin-upstream.md) | 详细 | 上游管理页面交互与校验规则 | 已实现 |
| └ [admin-instance](requirements/proxy/admin-instance.md) | 详细 | 网关实例管理页面交互与校验规则 | 已实现 |

### 日志与可观测（observability/）

| 文档 | 层级 | 简介 | 状态 |
|---|---|---|---|
| [overview](requirements/observability/overview.md) | 概要 | 日志与可观测模块范围：审计与会话分析 | 已实现 |
| ├ [log-audit](requirements/observability/log-audit.md) | 详细 | 日志列表查询筛选、详情双视角报文、流式响应还原、执行链路重建 | 已实现 |
| └ [session-analysis](requirements/observability/session-analysis.md) | 详细 | 按 session_id 聚合会话，浏览会话内请求序列 | 已实现 |

### 测试支撑（testing/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [mock-upstream](requirements/testing/mock-upstream.md) | Mock LLM 服务技术规格，配合 E2E 测试使用 | 已实现 |

---

## 技术方案（tech-specs/）

API 接口文档由 `@fastify/swagger` 自动生成，启动后端后访问 `http://localhost/api/docs`。

### 反向代理（proxy/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [runtime](tech-specs/proxy/runtime.md) | 代理运行时：请求流程、路由匹配、URL 构造、认证、响应处理、错误码 | 已实现 |

### 日志与可观测（observability/）

| 文档 | 层级 | 简介 | 状态 |
|---|---|---|---|
| [log-audit](tech-specs/observability/log-audit.md) | 方案 | 日志列表查询、详情 API、双视角报文、前端组件 | 已实现 |
| [stream-reconstruction](tech-specs/observability/stream-reconstruction.md) | 方案 | SSE 解析、协议检测、OpenAI/Anthropic 流式还原算法 | 已实现 |
| [execution-timeline](tech-specs/observability/execution-timeline.md) | 方案 | Timeline 事件提取、Mermaid DSL 生成、前后端展示组件 | 已实现 |
| [session-analysis](tech-specs/observability/session-analysis.md) | 方案 | AggregatingMergeTree 物化视图、会话聚合查询、前端页面 | 已实现 |

---

## 测试方案（test-specs/）

### E2E 测试（e2e/）

E2E 场景天然跨子系统，按场景组织，不按子系统拆分。

| 文件 | 简介 | 状态 |
|---|---|---|
| [upstream-management](test-specs/e2e/upstream-management.md) | 上游管理页面的创建、编辑、删除、校验、API Key 掩码展示 | 已实现 |
| [instance-management](test-specs/e2e/instance-management.md) | 实例管理页面的创建、编辑、删除、复制 BaseURL、上游关联 | 已实现 |
| [proxy-forwarding](test-specs/e2e/proxy-forwarding.md) | 代理转发：认证模式、错误透传、SSE 流式、请求体转发、日志写入 | 已实现 |
| [log-audit](test-specs/e2e/log-audit.md) | 日志审计页面：筛选控件交互、日志列表展示、空状态 | 已实现 |
| [full-business-flow](test-specs/e2e/full-business-flow.md) | 完整业务流程：上游→实例→代理请求→日志审计 | 已实现 |

### API 测试（api/）

API 测试用例按子系统组织。

#### 反向代理（api/proxy/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [admin-upstreams](test-specs/api/proxy/admin-upstreams.md) | 上游 CRUD：创建、列表、详情、更新、删除、参数校验 | 已实现 |
| [admin-instances](test-specs/api/proxy/admin-instances.md) | 实例 CRUD：创建、列表、详情、更新、删除、auth_mode 校验 | 已实现 |
| [proxy-gateway](test-specs/api/proxy/proxy-gateway.md) | 代理转发：路由匹配、认证模式、错误处理、SSE 流式、日志写入、并发 | 已实现 |

#### 日志与可观测（api/observability/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [log-audit](test-specs/api/observability/log-audit.md) | 日志查询：分页、时间筛选、状态码/实例/路径筛选、组合条件、响应字段控制 | 已实现 |

### 前端单元测试（frontend/）

前端单元测试按页面/组件组织，使用 vitest + @testing-library/react + MSW。

| 文件 | 简介 | 状态 |
|---|---|---|
| [upstream-page](test-specs/frontend/upstream-page.md) | 上游管理页面：渲染、数据展示、弹窗交互、API 错误、空状态 | 已实现 |
| [instance-page](test-specs/frontend/instance-page.md) | 网关实例页面：渲染、数据展示、弹窗交互、API 错误 | 已实现 |
| [log-page](test-specs/frontend/log-page.md) | 日志查询页面：筛选器渲染、数据展示、API 错误 | 已实现 |

### 后端单元测试（unit/backend/）

后端单元测试按纯函数模块组织，使用 vitest。

| 文件 | 简介 | 状态 |
|---|---|---|
| [timeline](test-specs/unit/backend/timeline.md) | Timeline 解析与序列图 DSL 生成：OpenAI/Anthropic 协议解析、流式还原、边界处理 | 已实现 |
| [validation](test-specs/unit/backend/validation.md) | Zod schema 校验：创建/更新 schema、参数转换、superRefine 规则 | 已实现 |
| [proxy-pure-logic](test-specs/unit/backend/proxy-pure-logic.md) | Proxy 纯逻辑 + 工具函数：URL 构造、认证头替换、头过滤、错误格式化、API Key 掩码、model 提取 | 已实现 |

---

## 技术决策（decisions/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [ADR-001](decisions/ADR-001-代理请求URL路径去重.md) | 代理转发 URL 拼接时自动去除 baseUrl 与请求路径的重叠部分 | 已采纳 |

---

## 工作跟踪

| 文件 | 简介 |
|---|---|
| [todo](todo.md) | 上半部分 AI 整理的任务跟踪，下半部分用户手动记录临时想法与反馈 |
