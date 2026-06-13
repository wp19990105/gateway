# 数据模型

> 日期：2025-06-13
> 关联需求：[gateway-proxy](../requirements/proxy/gateway-proxy.md)、[流式响应还原](../requirements/observability/流式响应还原方案.md)、[执行链路重建](../requirements/observability/AI%20应用执行链路重建（Execution%20Timeline）方案.md)

## 1. 存储选型

| 数据库 | 用途 | 场景 |
|---|---|---|
| PostgreSQL | 运营数据 | OLTP：上游配置、实例管理，数据量小，需要事务 |
| ClickHouse | 日志数据 | OLAP：请求日志高频写入 + 多维聚合查询，TTL 自动清理 |

## 2. PostgreSQL

### upstream_llm — 上游 LLM 提供商

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | |
| name | varchar | 显示名称 |
| protocol | varchar(20) | `openai` / `anthropic` |
| base_url | varchar | 上游 API 地址 |
| api_key | varchar | 认证密钥 |
| created_at / updated_at | timestamptz | |

### gateway_instance — 网关实例

一个上游可有多个实例（不同 auth_mode、path_prefix）。

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | |
| name | varchar | 显示名称 |
| upstream_id | uuid FK → upstream_llm | 关联上游 |
| auth_mode | varchar(20) | `fixed` / `passthrough` |
| path_prefix | varchar UNIQUE | 代理路径前缀，即 instanceId |
| analysis_config | jsonb | 分析开关配置（enabled, sessionHeaderName） |
| created_at / updated_at | timestamptz | |

## 3. ClickHouse

### request_log — 请求日志

MergeTree 引擎，排序键 `(timestamp, instance_id)`，TTL `timestamp + INTERVAL 90 DAY`。

| 字段 | 类型 | 说明 |
|---|---|---|
| timestamp | DateTime64(3) | 请求时间戳（毫秒精度） |
| instance_id | String | 网关实例 ID |
| instance_name | String | 网关实例名称 |
| upstream_id | String | 上游 ID |
| upstream_name | String | 上游 LLM 名称 |
| method | String | HTTP 方法 |
| path | String | 请求路径 |
| request_body | String | 请求体 |
| response_body | String | 响应体 |
| status_code | UInt16 | HTTP 状态码 |
| latency_ms | UInt32 | 请求耗时（毫秒） |
| client_ip | String | 客户端 IP |
| error_msg | String | 错误信息 |
| request_headers | String | 原始请求头 |
| caller_request_headers | String | 调用方请求头 |
| response_headers | String | 响应头 |
| caller_request_line | String | 调用方 HTTP 请求行 |
| upstream_request_line | String | 上游 HTTP 请求行 |
| upstream_response_line | String | 上游 HTTP 响应行 |
| caller_response_line | String | 调用方 HTTP 响应行 |
| request_id | String | 请求唯一标识（UUID） |
| protocol | String | 协议类型（openai / anthropic） |
| model | String | 模型名称 |
| stream | UInt8 | 是否流式请求（0/1） |
| session_id | String | 会话 ID（从请求头解析） |

### session_summary — 会话汇总

AggregatingMergeTree，按 `(instance_id, session_id)` 聚合，通过物化视图 `session_summary_mv` 自动填充。

| 字段 | 类型 | 说明 |
|---|---|---|
| session_id | String | 会话 ID |
| instance_id | String | 网关实例 ID |
| instance_name | AggregateFunction(any, String) | 网关实例名称 |
| request_count | AggregateFunction(count) | 请求计数 |
| first_request_at | AggregateFunction(min, DateTime64(3)) | 首次请求时间 |
| last_request_at | AggregateFunction(max, DateTime64(3)) | 末次请求时间 |

session_id 通过请求头解析，不依赖应用额外埋点，在网关层自动关联同一会话的所有请求。
