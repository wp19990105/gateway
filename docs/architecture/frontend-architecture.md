# 前端架构


> 日期：2025-06-13
> 关联需求：[admin-upstream](../requirements/proxy/admin-upstream.md)、[admin-instance](../requirements/proxy/admin-instance.md)、[执行链路重建](../requirements/observability/AI%20应用执行链路重建（Execution%20Timeline）方案.md)

## 1. 技术栈

| 组件 | 版本 |
|---|---|
| React | 19 |
| Ant Design | 6.0 |
| React Router | v7 |
| 构建工具 | Vite |

## 2. 路由与页面

| 页面 | 路由 | 功能 |
|---|---|---|
| LLM 管理 | `/upstreams` | 上游 CRUD 表格 |
| 网关实例 | `/instances` | 实例 CRUD 表格 + 30 天请求统计 |
| 日志审计 | `/logs` | 请求日志多维筛选 + 分页查询 |
| 日志分析 | `/analysis` | 按实例→session→请求的层级分析视图 |

## 3. 布局

左侧可折叠导航（展开 232px / 收起 64px）+ 右侧内容区。

## 4. API 调用

API 调用封装于 `services/api.ts`，`baseURL=/api/admin`，依赖 Nginx 反向代理转发到 backend。前端不直连 backend:8000。
