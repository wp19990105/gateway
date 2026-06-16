# 网关实例管理 — API 测试用例

> 日期：2026-06-16
> 关联需求：[admin-instance](../../../requirements/proxy/admin-instance.md)
> 关联方案：[runtime](../../../tech-specs/proxy/runtime.md)

## 1. 覆盖接口

`POST /api/admin/instances`、`GET /api/admin/instances`、`GET /api/admin/instances/:id`、`PUT /api/admin/instances/:id`、`DELETE /api/admin/instances/:id`

验证网关实例的完整 CRUD 生命周期，包括关联上游、认证模式校验、自动生成路由标识。

## 2. 测试环境

- 测试数据库（PostgreSQL），每次测试后清理 `gateway_instance` 和 `upstream_llm` 表
- 需先创建关联的上游作为前置数据

## 3. 测试用例

### 3.1 POST /api/admin/instances — 创建实例

| 编号 | 场景 | 方法 | 路径 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-I001 | 使用 fixed 认证模式创建 | POST | /api/admin/instances | `{"name":"Test Instance","upstream_id":"<upstream.id>","auth_mode":"fixed"}` | 201 | 返回创建对象，含 `name`、`authMode`、`pathPrefix` |
| TC-I002 | 使用 passthrough 认证模式创建 | POST | /api/admin/instances | `{"name":"Test Instance","upstream_id":"<upstream.id>","auth_mode":"passthrough"}` | 201 | `authMode` 为 `passthrough`，`pathPrefix` 自动生成 |
| TC-I003 | 无效 auth_mode | POST | /api/admin/instances | `{"name":"Bad","upstream_id":"<upstream.id>","auth_mode":"invalid"}` | 400 | 校验错误 |
| TC-I004 | 缺少 upstream_id | POST | /api/admin/instances | `{"name":"test","auth_mode":"passthrough"}` | 400 | 校验错误 |

### 3.2 GET /api/admin/instances — 查询实例列表

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-I005 | 空列表 | GET | /api/admin/instances | — | 200 | `[]` |
| TC-I006 | 返回已创建的实例 | GET | /api/admin/instances | — | 200 | 数组，包含已创建的实例，按创建时间排序 |

### 3.3 GET /api/admin/instances/:id — 查询单个实例

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-I007 | 查询不存在的 ID | GET | /api/admin/instances/00000000-0000-0000-0000-000000000000 | — | 404 | 错误响应 |

### 3.4 PUT /api/admin/instances/:id — 更新实例

| 编号 | 场景 | 方法 | 路径 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-I008 | 更新实例名称 | PUT | /api/admin/instances/:id | `{"name":"Updated"}` | 200 | 返回更新后对象，`name` 已变更 |
| TC-I009 | 更新不存在的 ID | PUT | /api/admin/instances/00000000-0000-0000-0000-000000000000 | `{"name":"x"}` | 404 | 错误响应 |

### 3.5 DELETE /api/admin/instances/:id — 删除实例

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-I010 | 删除已存在的实例 | DELETE | /api/admin/instances/:id | — | 204 | 空响应体，再次查询返回 404 |
| TC-I011 | 删除不存在的 ID | DELETE | /api/admin/instances/00000000-0000-0000-0000-000000000000 | — | 404 | 错误响应 |

## 4. 边界与异常

| 编号 | 场景 | 条件 | 预期状态码 | 预期行为 |
|---|---|---|---|---|
| TC-I-E01 | 缺少 upstream_id | 创建时不传 `upstream_id` | 400 | 返回校验错误，明确提示缺少字段 |
| TC-I-E02 | 认证模式值非法 | `auth_mode` 不是 `fixed` 或 `passthrough` | 400 | 返回校验错误 |

## 5. 验收标准

- [ ] 所有 TC-I 用例通过
- [ ] 所有 TC-I-E 异常用例通过
- [ ] 创建时 `pathPrefix` 自动生成且唯一
- [ ] 删除后实例不可再查询
