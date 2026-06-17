# 上游管理 — API 测试用例

> 日期：2026-06-16
> 关联需求：[admin-upstream](../../../requirements/proxy/admin-upstream.md)
> 关联方案：[runtime](../../../tech-specs/proxy/runtime.md)

## 1. 覆盖接口

`POST /api/admin/upstreams`、`GET /api/admin/upstreams`、`GET /api/admin/upstreams/:id`、`PUT /api/admin/upstreams/:id`、`DELETE /api/admin/upstreams/:id`

验证上游 LLM 提供商的完整 CRUD 生命周期，包括正常创建、参数校验、列表排序、更新、删除及 404 处理。

## 2. 测试环境

- 测试数据库（PostgreSQL），每次测试后清理 `upstream_llm` 表
- 无需 mock 外部服务

## 3. 测试用例

### 3.1 POST /api/admin/upstreams — 创建上游

| 编号 | 场景 | 方法 | 路径 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-U-create-upstream | 正常创建 OpenAI 上游 | POST | /api/admin/upstreams | `{"name":"Test OpenAI","protocol":"openai","base_url":"https://api.openai.com","api_key":"sk-test123"}` | 201 | 返回创建对象，含 `id`、`name`、`protocol`、`baseUrl`、`apiKey` |
| TC-U-create-empty-fields | 必填字段值为空 | POST | /api/admin/upstreams | `{"name":"","protocol":"","base_url":"","api_key":""}` | 400 | 校验错误 |
| TC-U-create-missing-name | 缺少名称字段 | POST | /api/admin/upstreams | `{"protocol":"openai","base_url":"https://api.openai.com","api_key":"sk-test123"}` | 400 | 校验错误 |
| TC-U-create-invalid-protocol | 无效协议类型 | POST | /api/admin/upstreams | `{"name":"test","protocol":"invalid","base_url":"http://x.com","api_key":"sk"}` | 400 | 校验错误 |

### 3.2 GET /api/admin/upstreams — 查询上游列表

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-U-list-empty | 空列表 | GET | /api/admin/upstreams | — | 200 | `[]` |
| TC-U-list-all | 返回所有上游，按创建时间倒序 | GET | /api/admin/upstreams | — | 200 | 数组，最新的在前 |

### 3.3 GET /api/admin/upstreams/:id — 查询单个上游

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-U-get-by-id | 查询已存在的上游 | GET | /api/admin/upstreams/:id | — | 200 | 返回上游对象，`name` 与创建时一致 |
| TC-U-get-not-found | 查询不存在的 ID | GET | /api/admin/upstreams/00000000-0000-0000-0000-000000000000 | — | 404 | `{"detail":"Upstream not found"}` |

### 3.4 PUT /api/admin/upstreams/:id — 更新上游

| 编号 | 场景 | 方法 | 路径 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-U-update-name | 更新名称 | PUT | /api/admin/upstreams/:id | `{"name":"Updated Name"}` | 200 | 返回更新后对象，`name` 已变更 |
| TC-U-update-not-found | 更新不存在的 ID | PUT | /api/admin/upstreams/00000000-0000-0000-0000-000000000000 | `{"name":"x"}` | 404 | 错误响应 |

### 3.5 DELETE /api/admin/upstreams/:id — 删除上游

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-U-delete-by-id | 删除已存在的上游 | DELETE | /api/admin/upstreams/:id | — | 204 | 空响应体，再次查询返回 404 |
| TC-U-delete-not-found | 删除不存在的 ID | DELETE | /api/admin/upstreams/00000000-0000-0000-0000-000000000000 | — | 404 | 错误响应 |

## 4. 边界与异常

| 编号 | 场景 | 条件 | 预期状态码 | 预期行为 |
|---|---|---|---|---|
| TC-U-create-validation-missing-name | 缺少名称字段 | 仅传 `protocol`、`base_url`、`api_key` | 400 | 返回校验错误 |
| TC-U-create-validation-protocol | 无效协议类型 | `protocol` 不是 `openai` 或 `anthropic` | 400 | 返回校验错误 |

## 5. 验收标准

- [ ] 所有 TC-U 用例通过
- [ ] 所有 TC-U-E 异常用例通过
- [ ] 创建后查询列表能看到新记录
- [ ] 删除后查询返回 404
