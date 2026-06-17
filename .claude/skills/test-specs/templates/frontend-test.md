<!--
  模板使用说明：
  - 前端单元测试文档，按页面/组件组织，描述前端组件的单元测试验证点
  - 聚焦 WHAT 怎么测（渲染、交互、数据展示、错误处理），不写实现细节
  - 标题用中文，日期填当天，关联需求链接到对应的需求文档
  - 用例编号使用描述性标签，格式：UT-<页面前缀>-<描述性slug>
    - 页面前缀：UP=UpstreamPage, INST=InstancePage, LOG=LogPage, ANALYZE=AnalysisPage
    - slug 用 kebab-case 描述测试场景，如 page-loads、table-data、modal-opens、api-error
    - 示例：UT-UP-page-loads、UT-LOG-filter-inputs、UT-INST-api-error
-->
# [页面/组件名称] — 前端单元测试用例

> 日期：YYYY-MM-DD
> 关联需求：[链接到需求文档]
> 测试工具：vitest + @testing-library/react + MSW

## 1. 被测组件

<!-- 被测页面/组件的路径和职责描述。 -->

| 组件 | 路径 | 说明 |
|---|---|---|
| `<PageName />` | `src/pages/PageName.tsx` | 页面的职责描述 |

## 2. Mock API

<!-- 列出测试中 MSW mock 的 API 端点及其默认返回值。 -->

| 方法 | 路径 | 默认返回值 |
|---|---|---|
| GET | /api/admin/xxx | 包含 N 条数据的数组 |
| POST | /api/admin/xxx | 201 + 创建的对象 |

## 3. 测试用例

<!--
  按测试分类组织（渲染 / 数据展示 / 交互 / 错误处理 / 空状态）。
  每个用例用表格描述：编号、分类、场景描述、关键断言。
-->

### 3.1 渲染

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-X-page-loads | 页面加载后渲染关键元素 | 页面标题、按钮、表格等关键 UI 存在 |

### 3.2 数据展示

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-X-table-data | API 返回数据后正确展示 | 表格中显示 API 返回的字段值 |

### 3.3 交互

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-X-modal-opens | 点击按钮后弹窗出现 | 弹窗标题、表单字段存在 |

### 3.4 错误处理

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-X-api-error | API 返回 500 时显示错误 | 显示错误提示信息 |

### 3.5 空状态

| 编号 | 场景 | 关键断言 |
|---|---|---|
| UT-X-empty-data | API 返回空数组时页面正常 | 页面不崩溃，关键按钮仍可用 |


## 4. 验收标准

- [ ] 所有 UT-X 用例通过
- [ ] 异常路径有覆盖
