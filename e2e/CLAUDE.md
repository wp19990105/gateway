# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 常用命令

### Docker 一键执行

```bash
# 完整 CI 运行（构建、启动所有服务、运行测试、退出）
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright

# 仅运行 API 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=api

# 仅运行 UI 测试
docker compose -f docker-compose.e2e.yml run --rm playwright npx playwright test --project=ui

# 清理
docker compose -f docker-compose.e2e.yml down -v
```

### 宿主机本地调试

```bash
# 1. 启动后端服务（不含 playwright 容器）
docker compose -f docker-compose.e2e.yml up -d --build test-postgres test-clickhouse mock-upstream backend frontend

# 2. 首次使用创建 .env 文件（后续无需重复）
cat > .env << 'EOF'
API_BASE_URL=http://localhost:8001
UI_BASE_URL=http://localhost:8080
MOCK_UPSTREAM_URL=http://localhost:8090
POSTGRES_HOST=localhost
POSTGRES_PORT=5434
POSTGRES_USER=test
POSTGRES_PASSWORD=test
POSTGRES_DB=gateway_test
CLICKHOUSE_HOST=localhost
CLICKHOUSE_PORT=8125
CLICKHOUSE_USER=test
CLICKHOUSE_PASSWORD=test
CLICKHOUSE_DB=gateway_test
CHROME_NO_SANDBOX=true
EOF

# 3. 运行测试（.env 由 playwright.config.ts 自动加载）
npx playwright test --ui            # 可视化调试
pnpm run test:debug                 # 同上，快捷方式
pnpm run test:api                   # 仅 API 测试（命令行）
```

`playwright.config.ts` 启动时自动加载 `.env`，Docker 环境中 docker-compose.e2e.yml 直接注入环境变量，无需 `.env` 文件。

**所有配置统一由 `helpers/config.ts` 从环境变量读取，不设代码默认值。** 缺失必需变量时会在启动阶段直接报错，不会静默回退。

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

## 测试覆盖率检查

完整 CI 运行会自动检查测试方案覆盖率（测试代码 vs `docs/test-specs/` 中定义的用例）。

```bash
# 本地检查（从项目根目录运行）
node tools/check-test-coverage.mjs

# 查看 JSON 格式报告
node tools/check-test-coverage.mjs --format=json

# 自定义阈值
node tools/check-test-coverage.mjs --threshold=70

# 仅检查特定模块
node tools/check-test-coverage.mjs --module=upstream-api
```

覆盖率基于 `[TC-U001]` 标签约定：测试名称中以 `[TC-*]` / `[E2E-*]` 前缀标注对应 spec 用例编号。编写新测试时，从 `docs/test-specs/` 中找到对应用例编号，加入测试名即可建立追溯。

配置文件：`docs/test-specs/manifest.json` — 声明每个 spec 文档与测试目录的映射关系及覆盖率阈值。
