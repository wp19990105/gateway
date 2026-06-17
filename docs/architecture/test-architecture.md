# 测试架构总览

> 日期：2025-06-16

## 1. 测试分层

```
E2E 测试（Playwright）
  ├── UI 测试：浏览器操作管理面板，验证页面交互
  └── API 测试：直接 HTTP 请求后端，验证接口契约

单元测试（Vitest）
  ├── 后端：路由 / 服务逻辑验证，数据库 mock
  └── 前端：组件渲染、用户交互、API mock
```

| 测试层 | 工具 | 目录 |
|---|---|---|
| E2E UI 测试 | Playwright | `e2e/tests/ui/` |
| E2E API 测试 | Playwright | `e2e/tests/api/` |
| 后端单元测试 | Vitest | `backend/__tests__/` |
| 前端单元测试 | Vitest | `frontend/src/__tests__/` |


## 2. 测试基础设施

### 2.1 服务拓扑（E2E 全栈测试）

`docker-compose.e2e.yml` 启动以下服务：

```
Playwright 容器（测试运行器）
  ├── → backend:8000     Fastify API（连接 test-postgres + test-clickhouse）
  ├── → frontend:80      React SPA + Nginx
  └── → mock-upstream:8090  Mock LLM 服务
```

### 2.2 Mock 上游服务

`e2e/mock-upstream/` 提供独立的 Fastify 服务，模拟 OpenAI 和 Anthropic API：

- 支持 `/v1/chat/completions` 和 `/v1/messages` 端点
- 基于规则匹配响应（contains / regex），支持流式和非流式
- Web UI（`:8090/mockllm`）可动态管理规则
- 配置文件持久化（`config.json`）

> 详细规格见 [mock-upstream 需求](../requirements/testing/mock-upstream.md)

### 2.3 测试数据库

| 服务 | 端口 | 说明 |
|---|---|---|
| test-postgres | 5433 | 独立实例，不污染开发库 |
| test-clickhouse | 8124 | 独立实例，不污染开发库 |

## 3. 测试方案文档

测试方案文档位于 `docs/test-specs/`，按 E2E 场景和 API 子系统组织。完整索引见 [docs/docs-guide.md](../docs-guide.md)。


### 3.1 可追溯映射

`docs/test-specs/manifest.json` 建立测试方案文档到测试代码的映射，测试代码通过 `@tc` 注解引用用例编号：

```typescript
// @tc TC-U01
test("should create upstream with valid data", async () => { ... });
```

```bash
cd backend && pnpm run test:trace   # 检查测试覆盖率和用例追溯
```
