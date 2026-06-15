# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 常用命令

```bash
cd frontend
pnpm install
pnpm run dev        # 开发服务器，端口 3000，/api 和 /gateway 代理到 localhost:8000
pnpm run build      # 生产构建到 dist/
pnpm run lint       # ESLint 检查
pnpm run format     # Prettier 格式化
pnpm run test       # vitest 单次运行
pnpm run test:watch # vitest watch 模式
```

## 架构

前端 SPA，通过 Nginx 代理连接到 backend：

```
客户端 → Nginx(:80) → 前端静态文件
                    → /api/* 代理到 backend:8000
                    → /gateway/* 代理到 backend:8000（流式传输，buffering off）
```

## 分层 (`src/`)

| 文件 | 职责 |
|---|---|
| `App.tsx` | 根组件：Ant Design Layout + react-router-dom 路由 |
| `pages/UpstreamPage.tsx` | 上游 LLM 配置的 CRUD 表格 |
| `pages/InstancePage.tsx` | 网关实例的 CRUD 表格 |
| `pages/LogPage.tsx` | ClickHouse 请求日志查询（时间范围、状态码、实例、路径过滤） |
| `pages/AnalysisPage.tsx` | 会话分析（按实例→会话→请求层级浏览） |
| `components/LogDetailDrawer.tsx` | 日志详情抽屉：调用方/上游双视角、流式还原、执行链路展示 |
| `components/TimelineView.tsx` | 执行链路时间线可视化 |
| `components/SequenceDiagramView.tsx` | Mermaid 序列图渲染 |
| `services/api.ts` | Axios 实例，baseURL=`/api/admin`，封装所有 API 调用 |
| `types/index.ts` | 共享 TypeScript 类型定义（Upstream、Instance、LogEntry 等） |
| `utils/streamReconstruction.ts` | SSE 流式响应还原（OpenAI + Anthropic 协议） |

## 重要注意事项

- **API base URL 硬编码**：`api.ts` 中 baseURL 写死为 `/api/admin`，依赖 Vite 开发代理或 nginx 生产代理转发到后端。
- **TypeScript 严格模式**：`tsconfig.json` 启用 `strict: true`，`noEmit: true`（由 Vite 处理编译）。
- **ESLint + Prettier**：`eslint.config.js` 和 `.prettierrc`，`noUnusedLocals` 和 `noUnusedParameters` 已启用。
