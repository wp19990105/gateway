# 上游管理页面 — 前端单元测试用例

> 日期：2025-06-17
> 关联需求：[admin-upstream](../../requirements/proxy/admin-upstream.md)
> 测试工具：vitest + @testing-library/react + MSW

## 1. 被测组件

| 组件 | 路径 | 说明 |
|---|---|---|
| `<UpstreamPage />` | `src/pages/UpstreamPage.tsx` | 上游 LLM 配置的 CRUD 表格页面 |

## 2. Mock API

| 方法 | 路径 | 默认返回值 |
|---|---|---|
| GET | /api/admin/upstreams | 含 1 条上游数据的数组 |
| POST | /api/admin/upstreams | 201 + `{ id: 2, name: "new" }` |

## 3. 测试用例

### 3.1 渲染

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-UP-page-loads | 页面加载后渲染"添加上游 LLM"按钮 | `screen.getByText("添加上游 LLM")` 存在 |

### 3.2 数据展示

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-UP-table-data | API 返回数据后表格展示上游名称、协议、API 地址 | 表格显示 "OpenAI"、"openai"、"https://api.openai.com" |

### 3.3 交互

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-UP-modal-opens | 点击"添加上游 LLM"按钮后弹出创建弹窗 | 弹窗标题"创建上游"、名称输入框存在 |

### 3.4 错误处理

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-UP-api-error | API 返回 500 时显示错误提示 | `screen.getByText("加载失败")` 存在 |

### 3.5 空状态

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-UP-empty-data | API 返回空数组时页面不崩溃 | "添加上游 LLM"按钮仍存在 |

## 4. 改进建议

- [ ] 补充编辑操作的完整交互测试（点击编辑→修改→提交→列表更新）
- [ ] 补充删除操作的完整交互测试（点击删除→确认→列表更新）
- [ ] 补充创建表单提交错误测试（409 冲突、400 参数错误时的提示）
- [ ] 补充创建成功后弹窗关闭、列表自动刷新的端到端交互

## 5. 验收标准

- [ ] 所有 UT-UP 用例通过
- [ ] API 错误场景覆盖
- [ ] 空数据场景覆盖
