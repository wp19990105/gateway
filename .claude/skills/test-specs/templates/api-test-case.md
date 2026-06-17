<!--
  模板使用说明：
  - API 测试用例文档，按子系统组织，描述接口级别的测试验证点
  - 聚焦 WHAT 怎么测（请求参数、预期响应），不写 HOW 实现
  - 标题用中文，日期填当天，关联需求链接到对应的需求文档
  - 用例编号使用描述性标签，格式：TC-<子系统前缀>-<描述性slug>
    - 子系统前缀：U=Upstream, I=Instance, P=Proxy, L=Log（按子系统确定，全文档统一）
    - slug 用 kebab-case 描述测试场景，如 create-upstream、get-not-found、filter-status-code
    - 示例：TC-U-create-upstream、TC-U-create-empty-fields、TC-P-auth-fixed-openai
-->
# [接口/功能名称] — API 测试用例

> 日期：YYYY-MM-DD
> 关联需求：[链接到需求文档]
> 关联技术方案：[链接到技术方案（如有）]

## 1. 覆盖接口

<!-- 列出本文件覆盖的接口路径。 -->

## 2. 测试环境

<!-- 需要的 mock 服务、测试数据、前置条件。没有特殊要求可省略。 -->

## 3. 测试用例

<!--
  每个接口一个子节，用表格组织测试用例。
  表格列：编号、场景、方法、路径、请求参数、预期状态码、预期响应
  编号格式：TC-<子系统前缀>-<描述性slug>（如 TC-U-create-upstream）
-->

### 3.1 [接口名称]

| 编号 | 场景 | 方法 | 路径 | 请求体/参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-X-create | 正常创建 | POST | /api/admin/xxx | `{"name": "test"}` | 201 | 返回创建的对象，包含 id |
| TC-X-create-empty-fields | 参数校验失败 | POST | /api/admin/xxx | `{"name": ""}` | 400 | `{"error": "..."}` |
| TC-X-get-not-found | 资源不存在 | GET | /api/admin/xxx/999 | — | 404 | `{"error": "not found"}` |

## 4. 边界与异常

<!--
  数据量极大、并发冲突、超时、上游不可用等边界和异常场景。
  没有特殊处理的可以省略。
  编号格式同上，slug 中体现异常场景（如 TC-U-create-validation-missing-name）
-->

| 编号 | 场景 | 条件 | 预期状态码 | 预期行为 |
|---|---|---|---|---|
| TC-X-create-concurrent-duplicate | 并发创建同名资源 | 同时发两个请求 | ≥1 个 201 | 只有一个创建成功 |

## 5. 验收标准

<!-- 可从外部验证的检查项 -->
- [ ] 所有 TC-X 用例通过
