# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 概述

mock-upstream 是一个基于 Fastify 的可编程模拟上游 LLM 服务器，用于 E2E 测试中替代真实的 OpenAI / Anthropic API。

## 常用命令

```bash
cd e2e/mock-upstream
pnpm install
pnpm tsx src/index.ts        # 直接运行
pnpm tsx watch src/index.ts  # 开发模式热重载
```

也可以在 E2E Docker Compose 中运行：
```bash
docker compose -f docker-compose.e2e.yml up --build mock-upstream
```

## 架构

```
mock-upstream:8090 → Fastify
  ├── POST /v1/chat/completions    — OpenAI 协议（JSON + SSE 流式）
  ├── POST /v1/messages            — Anthropic 协议
  ├── GET  /mockllm                — Web 调试 UI
  ├── /api/config/*                — 响应规则 CRUD
  └── /__control/*                 — 测试控制端点（health, requests）
```

## 分层 (`src/`)

| 文件 | 职责 |
|---|---|
| `index.ts` | Fastify 应用入口，注册所有路由和插件 |
| `config.ts` | 环境变量解析（PORT, HOST, CONFIG_PATH） |
| `types.ts` | TypeScript 类型定义（ConfigRule, AppConfig, TrackedRequest 等） |
| `routes/llm.ts` | LLM API 端点：`/v1/chat/completions` 和 `/v1/messages` |
| `routes/control.ts` | 控制端点：`/__control/health`、`/__control/requests` |
| `routes/mockllm-ui.ts` | Web 调试 UI 页面 `/mockllm` |
| `routes/ui-config.ts` | 配置管理 API：`/api/config/*` 的 CRUD |
| `services/config-store.ts` | 基于内存的配置存储 + JSON 文件持久化 |
| `services/request-tracker.ts` | 记录请求历史，供 E2E 测试断言使用 |
| `services/response-formatter.ts` | OpenAI 和 Anthropic 响应格式构建 |
| `services/rule-engine.ts` | 基于内容和路径的响应规则匹配 |
| `static/ui.html` | 调试 UI 页面（内联 HTML/CSS/JS） |

## 双协议支持

- **OpenAI 协议**：`POST /v1/chat/completions`，支持 JSON 和 SSE 流式响应，使用 `Authorization: Bearer <key>` 头
- **Anthropic 协议**：`POST /v1/messages`，使用 `x-api-key: <key>` 头

## 数据持久化

- 运行时配置保存到 `data/config.json`
- 请求记录仅保存在内存中（重启丢失）
- 启动时自动从 `data/config.json` 恢复配置

## 旧版实现

`server.ts` 是原始的零依赖 `node:http` 实现（187 行），使用 `node --experimental-strip-types` 运行。当前以 `src/` 下的 Fastify 版本为准，`server.ts` 仅作保留参考。

## 重要注意事项

- **包管理器**：使用 pnpm（`pnpm-lock.yaml`）
- **无数据库依赖**：仅 2 个运行时依赖（Fastify + @fastify/cors），无 ORM
- **协议区分**：根据请求头格式自动判断 OpenAI（`Authorization: Bearer`）和 Anthropic（`x-api-key`）协议
