# 文档索引

## 需求方案（requirements/）

按功能模块组织，每个子目录对应一个模块，Claude 按需加载：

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

## 架构设计（architecture/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [system-overview](architecture/system-overview.md) | 系统架构总览：部署拓扑、请求链路、数据模型、API 面 | 草稿 |
| [proxy-runtime](architecture/proxy-runtime.md) | 代理运行时：路由匹配、URL 构造、认证模式、响应处理、错误码 | 已实现 |

## 技术规范（specs/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [code-style](specs/code-style.md) | TypeScript 代码风格、命名约定、文件组织规范 | 定稿 |
| [frontend-design](specs/frontend-design.md) | 前端页面组件、路由、API 调用规范 | 定稿 |
| [Design](specs/Design.md) | Ant Design 6.0 UI 设计 Token 规范（半成品） | 草稿 |

## 临时文件

| 文件 | 简介 |
|---|---|
| [tmp](tmp.md) | 临时问题描述，通过 @ 引用供 Claude 使用 |

## 模板（templates/）

新建文档时从 `templates/` 拷贝对应模板：

| 模板 | 适用场景 |
|---|---|
| [architecture](templates/architecture.md) | 架构设计文档 |
| [adr](templates/adr.md) | 技术决策记录 |

## 技术决策（decisions/）

| 文件 | 简介 | 状态 |
|---|---|---|
| [ADR-001](decisions/ADR-001-代理请求URL路径去重.md) | 代理转发 URL 拼接时自动去除 baseUrl 与请求路径的重叠部分 | 已采纳
