# 日志查询页面 — 前端单元测试用例

> 日期：2025-06-17
> 关联需求：[log-audit](../../requirements/observability/log-audit.md)
> 测试工具：vitest + @testing-library/react + MSW

## 1. 被测组件

| 组件 | 路径 | 说明 |
|---|---|---|
| `<LogPage />` | `src/pages/LogPage.tsx` | 请求日志查询页面，支持时间范围、状态码、实例、路径等筛选 |

## 2. Mock API

| 方法 | 路径 | 默认返回值 |
|---|---|---|
| GET | /api/admin/logs | 分页格式的日志数据（`{ items, total, page, page_size }`） |
| GET | /api/admin/instances | 含 1 条上游数据的数组（筛选下拉框需要） |
| GET | /api/admin/logs/:requestId | 日志详情（含 request_body、response_body 等完整报文） |

## 3. 测试用例

### 3.1 渲染

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-LOG-filter-inputs | 页面加载后渲染日期选择器和搜索输入框 | Start date / End date 输入框、"路径模糊搜索"输入框存在 |

### 3.2 数据展示

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-LOG-table-data | API 返回数据后表格展示 HTTP 方法和路径 | 表格显示 "POST"、"/v1/chat/completions" |

### 3.3 错误处理

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-LOG-api-error | 日志 API 返回 500 时显示错误提示 | `screen.getByText("加载失败")` 存在 |

## 4. 改进建议

- [ ] 补充筛选器交互测试（选择日期后 API 调用参数正确、输入搜索关键词后触发查询）
- [ ] 补充分页交互测试（点击翻页后 API 调用参数正确）
- [ ] 补充空数据状态测试（API 返回 0 条日志时显示空状态）
- [ ] 补充日志详情抽屉测试（点击"详情"按钮后抽屉打开、展示请求/响应报文）
- [ ] 补充流式还原和执行链路组件的测试

## 5. 验收标准

- [ ] 所有 UT-LOG 用例通过
- [ ] API 错误场景覆盖
