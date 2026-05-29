# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 常用命令

```bash
# 完整 CI 运行（构建、启动所有服务、运行测试、退出）
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 仅运行 API 测试（37 个用例）
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=api

# 仅运行 UI 测试（15 个用例）
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

## 架构

`docker-compose.e2e.yml` 启动 6 个服务：

- `test-postgres`、`test-clickhouse` — 隔离的测试数据库
- `mock-upstream` — 模拟上游 LLM 服务器（端口 8090），支持控制 API 配置响应
- `backend` — 指向测试数据库和 mock-upstream
- `frontend` — nginx 生产构建
- `playwright` — 官方 Playwright Docker 镜像，执行测试

## 数据隔离

每个测试 `describe` 的 `beforeEach` 执行 `resetAll()` 清空 Postgres 和 ClickHouse，并通过 admin API 创建测试数据（不直接插入 DB）。

## mock-upstream 交互

mock-upstream 是可编程的模拟 LLM 服务器，用于替代真实 LLM 提供商。E2E 测试通过控制 API 操控它：

- `POST /__control/responses` — 配置响应规则（状态码、延迟、响应体）
- `GET /__control/requests` — 断言请求头是否正确转发（验证 Authorization 等头部）
- `DELETE /__control/requests` — 在测试之间重置状态

mock-upstream 详情见 `mock-upstream/CLAUDE.md`。
