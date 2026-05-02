# 测试规范

## 概述

项目使用 Vitest 作为前后端统一的测试框架，两端测试策略不同但共享一致的运行器和断言语法。

## 运行测试

```bash
# 后端（需要先启动测试数据库）
docker compose -f docker-compose.test.yml up -d
cd backend && pnpm run test

# 前端
cd frontend && pnpm run test
```

## 前端测试

### 原理

用 jsdom 模拟浏览器环境，用 MSW 在 HTTP 层拦截所有 API 请求，返回 mock 数据。组件不需要连接真实后端即可完成渲染和交互验证。

### 流程

```
render(Component) → useEffect/fetchData → axios.get('/api/admin/...')
    │
    ▼ (MSW 拦截)
setupServer handler → HttpResponse.json(mockData)
    │
    ▼
组件 setState → DOM 更新 → screen.getByText(...) 断言
```

### 核心工具

- **jsdom** — 模拟 DOM，不启动真实浏览器
- **MSW** — 拦截网络请求，每个测试文件用 `setupServer` 注册自己的 handler
- **Testing Library** — `render()` 渲染组件，`screen` 查询 DOM，`userEvent` 模拟点击和输入

### 关键约定

- Mock 数据的字段名和类型必须与后端实际响应的 JSON key 一致
- `onUnhandledRequest: "bypass"` 表示未匹配的请求放行不报错，排查问题时可临时改为 `"error"`
- Ant Design 依赖 `window.matchMedia`，需在 `beforeAll` 中 mock

## 后端测试

### 原理

用 Fastify 内置的 `app.inject()` 在进程内直接调用路由处理器（不走 TCP），用 nock 拦截代理解析中对上游 LLM 的 `fetch()` 调用。使用真实的测试数据库而非 mock。

### 流程

```
app.inject({ method, url, payload }) → 路由处理器 → Drizzle ORM 读写测试库 → 返回 JSON
                                                      │
                                          nock 拦截上游 fetch (仅 proxy 测试)
```

### 核心工具

- **app.inject()** — Fastify 内置的轻量级 HTTP 注入，请求在进程内完成
- **nock** — 拦截 proxy.ts 中对上游 LLM 的 HTTP 请求，返回模拟响应
- **真实数据库** — 测试连接独立的 test-postgres(5433) 和 test-clickhouse(8124)

### 关键约定

- `fileParallelism: false` 是必需的，防止多文件并发操作数据库产生竞态
- `afterEach` 清空所有表，保证测试隔离
- proxy 测试通过 Drizzle ORM 直接写库构建前置数据，不依赖 admin API
- 测试完成后 `nock.cleanAll()` 清理所有 scope

## 注意事项

1. 前后端共用 Drizzle ORM 定义的字段名（camelCase），前端 mock 数据和类型定义的字段名必须一致
2. 后端测试依赖真实数据库运行，CI 中需在测试前启动 `docker-compose.test.yml`
3. 新增页面或 API 时，至少覆盖：正常渲染、空数据、API 失败三种状态
