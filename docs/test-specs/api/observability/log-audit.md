# 日志查询 — API 测试用例

> 日期：2026-06-16
> 关联需求：[log-audit](../../../requirements/observability/log-audit.md)
> 关联方案：[log-audit](../../../tech-specs/observability/log-audit.md)

## 1. 覆盖接口

`GET /api/admin/logs` — 验证日志列表查询的分页、多维筛选、响应字段控制。

## 2. 测试环境

- 测试 ClickHouse，每次测试后清理 `request_log` 表
- 使用 `insertLog()` 直接写入测试数据

## 3. 测试用例

### 3.1 基础查询与分页

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-L-list-empty | 无日志时返回空 | GET | /api/admin/logs | — | 200 | `{"items":[],"total":0,"page":1,"page_size":20}` |
| TC-L-list-default-pagination | 默认分页（第 1 页，每页 20 条） | GET | /api/admin/logs | — | 200 | `total` 等于已写入日志数，`items` 按时间倒序 |
| TC-L-list-custom-pagination | 自定义分页 | GET | /api/admin/logs | `page=1&page_size=2` | 200 | `total=5`，`items` 有 2 条，`page=1`，`page_size=2` |
| TC-L-list-page-two | 翻到第 2 页 | GET | /api/admin/logs | `page=2&page_size=2` | 200 | `total=5`，`items` 有 2 条，`page=2` |

### 3.2 时间范围筛选

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-L-filter-start-time | 按 start_time 筛选 | GET | /api/admin/logs | `start_time=<1小时前ISO>` | 200 | 只返回最近 1 小时内的日志 |
| TC-L-filter-end-time | 按 end_time 筛选 | GET | /api/admin/logs | `end_time=<1小时前ISO>` | 200 | 只返回 1 小时前的日志 |
| TC-L-filter-time-range | start_time + end_time 组合 | GET | /api/admin/logs | `start_time=<2h前>&end_time=<30min前>` | 200 | 返回时间窗口内的日志 |

### 3.3 单条件筛选

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-L-filter-status-code | 按状态码筛选 | GET | /api/admin/logs | `status_code=500` | 200 | 只返回 `status_code=500` 的记录 |
| TC-L-filter-instance-id | 按实例 ID 筛选 | GET | /api/admin/logs | `instance_id=target-instance` | 200 | 只返回该实例的日志 |
| TC-L-filter-path-search | 按路径模糊搜索 | GET | /api/admin/logs | `path_search=embed` | 200 | 只返回 path 包含 "embed" 的记录 |

### 3.4 组合筛选

| 编号 | 场景 | 方法 | 路径 | 请求参数 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-L-filter-combined | 状态码 + 实例 ID 组合 | GET | /api/admin/logs | `status_code=500&instance_id=inst-a` | 200 | 只返回同时满足两个条件的记录 |
| TC-L-filter-no-match | 筛选无匹配结果 | GET | /api/admin/logs | `status_code=404`（实际无 404 日志） | 200 | `{"items":[],"total":0}` |

### 3.5 响应字段控制

| 编号 | 场景 | 方法 | 路径 | 预期行为 |
|---|---|---|---|---|
| TC-L-response-lightweight-fields | 列表返回轻量字段 | GET | /api/admin/logs | items 包含 `timestamp`、`request_id`、`instance_id`、`upstream_name`、`protocol`、`model`、`stream`、`method`、`path`、`status_code`、`latency_ms`、`client_ip` |
| TC-L-response-no-large-fields | 列表不返回大字段 | GET | /api/admin/logs | items 中不含 `request_body`、`response_body`、`request_headers` |

## 4. 边界与异常

| 编号 | 场景 | 条件 | 预期行为 |
|---|---|---|---|
| TC-L-pagination-large-page | 极大的页码 | `page=99999` | 返回空 items，total 仍为实际总数 |
| TC-L-filter-invalid-time | 无效的时间格式 | `start_time=not-a-date` | 返回 400 错误 |
| TC-L-pagination-exceed-page-size | page_size 超出范围 | `page_size=10000` | 被限制到最大允许值或返回 400 |

## 5. 验收标准

- [ ] 所有 TC-L 用例通过
- [ ] 所有 TC-L-E 异常用例通过
- [ ] 日志按时间倒序排列，分页准确
- [ ] 列表响应不包含大字段（request_body、response_body、request_headers）
- [ ] 所有筛选条件可组合使用，结果取交集
