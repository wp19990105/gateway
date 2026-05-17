# 前端单元测试说明

## 测试架构

| 项目 | 说明 |
|---|---|
| 测试框架 | vitest 4.x |
| 运行环境 | jsdom（模拟浏览器 DOM） |
| 组件渲染 | @testing-library/react |
| API mock | MSW (Mock Service Worker) v2 |
| 用户交互 | @testing-library/user-event |
| 配置文件 | `frontend/vitest.config.ts` |

vitest 配置要点：
- `globals: true` — 测试函数（`describe`、`it`、`expect` 等）无需 import，全局可用
- `environment: "jsdom"` — 模拟浏览器环境，支持 DOM API
- `plugins: [react()]` — 启用 JSX 转换
- `setupFiles: ["./__tests__/setup.ts"]` — 每个测试文件运行前自动执行

## setup.ts 说明

`__tests__/setup.ts` 在每个测试文件运行前执行，负责两项工作：

1. **导入 jest-dom matchers**：`import "@testing-library/jest-dom/vitest"` 注册自定义断言（如 `toBeInTheDocument()`、`toHaveTextContent()`）
2. **Polyfill 浏览器 API**：Ant Design 组件依赖以下浏览器 API，而 jsdom 不提供：
   - `window.matchMedia` — 用于响应式媒体查询，存根返回 `matches: false`
   - `ResizeObserver` — 用于监听元素尺寸变化，存根为空操作

## 测试文件说明

### 1. `pages/UpstreamPage.test.tsx` — 上游管理页面

**对应组件**：`src/pages/UpstreamPage.tsx`

**Mock 的 API**：
- `GET /api/admin/upstreams` → 返回含 LLM 上游的数组
- `POST /api/admin/upstreams` → 返回 201 + `{ id: 2, name: "new" }`

**测试用例（5 个）**：

| 用例 | 分类 | 说明 |
|---|---|---|
| renders the add button | 渲染 | 验证"添加上游 LLM"按钮在页面加载后立即渲染 |
| renders table with upstream data | 数据展示 | 等待 API 返回后，验证表格显示上游名称、协议、base URL |
| opens modal when add button is clicked | 交互 | 点击添加按钮后，验证弹窗出现且包含标题"创建上游"和"名称"输入框 |
| shows error message when API fails | 错误处理 | 覆盖 mock 返回 500，验证显示"加载失败" |
| shows empty table when API returns empty array | 空数据 | 覆盖 mock 返回空数组，验证页面不崩溃、按钮仍显示 |

### 2. `pages/InstancePage.test.tsx` — 网关实例页面

**对应组件**：`src/pages/InstancePage.tsx`

**Mock 的 API**：
- `GET /api/admin/instances` → 返回含 1 个实例的数组
- `GET /api/admin/upstreams` → 返回含 1 个上游的数组（实例创建时需要选上游LLM）

**测试用例（4 个）**：

| 用例 | 分类 | 说明 |
|---|---|---|
| renders the create button | 渲染 | 验证"创建网关实例"按钮存在 |
| renders table with instance data | 数据展示 | 等待数据加载后，验证表格显示实例名称、"固定 Key"（authMode）、"启用"状态 |
| opens modal when create button is clicked | 交互 | 点击创建按钮后，验证弹窗显示"创建实例"标题和"名称"输入框 |
| shows error message when API fails | 错误处理 | mock 返回 500，验证显示"加载失败" |

### 3. `pages/LogPage.test.tsx` — 日志查询页面

**对应组件**：`src/pages/LogPage.tsx`

**Mock 的 API**：
- `GET /api/admin/logs` → 返回分页格式的日志数据（`{ items, total, page, page_size }`）
- `GET /api/admin/instances` → 返回含 1 个上游的数组

**测试用例（3 个）**：

| 用例 | 分类 | 说明 |
|---|---|---|
| renders date picker inputs | 渲染 | 验证日期范围选择器和路径搜索输入框存在 |
| renders log data after fetch | 数据展示 | 等待数据加载后，验证表格显示 HTTP 方法"POST"和路径"/v1/chat/completions" |
| shows error message when logs API fails | 错误处理 | mock 返回 500，验证显示"加载失败" |

## 公共模式

### MSW Server 生命周期

每个测试文件都遵循相同的 MSW 生命周期：

```
beforeAll → server.listen({ onUnhandledRequest: "bypass" })  // 启动 mock，放行未匹配请求
afterEach → server.resetHandlers()                             // 重置为默认 mock
afterAll  → server.close()                                     // 关闭 server
```

`onUnhandledRequest: "bypass"` 避免对 Ant Design 内部发起的请求（如图标、样式）产生警告。

### 测试覆盖特定 handler

使用 `server.use()` 在单个测试中覆盖默认 mock：

```ts
server.use(http.get("/api/admin/instances", () =>
  HttpResponse.json({ error: "..." }, { status: 500 })
));
```

### 查询方式

- `screen.getByText()` — 按文本内容查找元素（同步）
- `screen.getByPlaceholderText()` — 按 placeholder 查找输入框
- `screen.getByLabelText()` — 按 label 查找表单控件
- `waitFor(() => { ... })` — 轮询等待异步渲染完成

### 交互模拟

使用 `userEvent.click()` 模拟用户点击，比 `fireEvent` 更接近真实浏览器行为。

## 改进建议

1. **补充编辑/删除操作测试**：当前只测试了创建弹窗的打开，缺少编辑和删除的交互测试（点击编辑按钮→修改→提交，点击删除→确认→验证列表更新）
2. **补充表单提交错误测试**：创建/编辑弹窗中提交失败时（如 409 冲突、400 参数错误），是否有错误提示？
3. **LogPage 交互测试不完整**：当前只验证了日期选择器渲染，缺少选择日期或输入搜索关键词后触发 API 调用的测试
4. **空数据状态覆盖不全**：UpstreamPage 有空数据测试，InstancePage 和 LogPage 缺少
5. **提取公共 MSW 配置**：当前每个文件都独立创建 `setupServer` 实例，可以在 `setup.ts` 中统一管理，各文件只按需覆盖 handler
