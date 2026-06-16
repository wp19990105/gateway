# 代理转发 — API 测试用例

> 日期：2026-06-16
> 关联需求：[gateway-proxy](../../../requirements/proxy/gateway-proxy.md)
> 关联方案：[runtime](../../../tech-specs/proxy/runtime.md)

## 1. 覆盖接口

`POST /gateway/:pathPrefix/*`、`GET /gateway/:pathPrefix/*`

验证反向代理核心功能：路由匹配、认证头替换/透传、SSE 流式转发、上游错误处理、ClickHouse 日志写入、并发处理。

## 2. 测试环境

- 测试数据库（PostgreSQL），每次测试后清理相关表
- 测试 ClickHouse，每次测试后清理 `request_log`
- 使用 nock mock 上游 LLM 服务响应

## 3. 测试用例

### 3.1 路由匹配

| 编号 | 场景 | 方法 | 路径 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|
| TC-P001 | 访问不存在的实例 | POST | /gateway/nonexistent/v1/chat/completions | 502 | `{"detail":"Instance not found"}` |

### 3.2 认证模式 — fixed（网关代持 Key）

| 编号 | 场景 | 方法 | 路径 | 条件 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-P002 | OpenAI 协议，fixed 模式替换 Authorization 头 | POST | /gateway/:prefix/v1/chat/completions | 客户端带 `Authorization: Bearer client-key`，上游 API key 为 `sk-upstream-key` | 200 | mock 上游收到 `Authorization: Bearer sk-upstream-key`，客户端原始 key 被替换 |
| TC-P003 | Anthropic 协议，fixed 模式设置 x-api-key 头 | POST | /gateway/:prefix/v1/messages | 客户端带 `x-api-key: client-key`，上游 API key 为 `sk-ant-upstream-key` | 200 | mock 上游收到 `x-api-key: sk-ant-upstream-key` |

### 3.3 认证模式 — passthrough（透传客户端 Key）

| 编号 | 场景 | 方法 | 路径 | 条件 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-P004 | Anthropic 协议，透传 Authorization 头 | POST | /gateway/:prefix/v1/messages | 客户端带 `Authorization: Bearer client-original-key` | 200 | mock 上游收到原始 `Authorization: Bearer client-original-key`，未被替换 |

### 3.4 上游错误处理

| 编号 | 场景 | 方法 | 路径 | 条件 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-P005 | 上游返回 500 | POST | /gateway/:prefix/v1/chat/completions | mock 上游响应 500 | 500 | 错误状态码透传 |
| TC-P006 | 上游不可达（连接拒绝） | POST | /gateway/:prefix/v1/chat/completions | mock 上游返回 ECONNREFUSED | 502 | 网关错误响应 |

### 3.5 SSE 流式转发

| 编号 | 场景 | 方法 | 路径 | 条件 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|
| TC-P007 | 转发 SSE 流 | POST | /gateway/:prefix/v1/chat/completions | mock 上游返回 `text/event-stream`，含多条 data 和 `[DONE]` | 200 | 响应体包含 `data:` 行和 `[DONE]` 标记 |

### 3.6 ClickHouse 日志记录

| 编号 | 场景 | 方法 | 路径 | 条件 | 预期写入 |
|---|---|---|---|---|---|
| TC-P008 | 成功请求写入日志 | POST | /gateway/:prefix/v1/chat/completions | 上游返回 200 | ClickHouse 有 1 条记录，`status_code=200`，含 `instance_id`、`method`、`upstream_name` |
| TC-P009 | 上游错误写入日志 | POST | /gateway/:prefix/v1/chat/completions | 上游返回 500 | ClickHouse 有 1 条记录，`status_code=500` |
| TC-P010 | 连接失败写入日志含错误信息 | POST | /gateway/:prefix/v1/chat/completions | 上游不可达 | ClickHouse 有 1 条记录，`status_code=502`，`error_msg` 非空 |

### 3.7 并发请求

| 编号 | 场景 | 方法 | 路径 | 条件 | 预期结果 |
|---|---|---|---|---|---|
| TC-P011 | 同一实例 3 个并发请求 | POST | /gateway/:prefix/v1/chat/completions | 同时发送 3 个请求 | 全部返回 200，ClickHouse 有 3 条独立日志 |

## 4. 边界与异常

| 编号 | 场景 | 条件 | 预期行为 |
|---|---|---|---|
| TC-P-E01 | 请求体为 JSON 嵌套结构 | 发送含多层嵌套 JSON 的请求体 | 原文转发不解析，上游收到的 body 与客户端发送一致 |
| TC-P-E02 | 超时处理 | 上游响应时间超过配置的超时阈值 | 返回 504，日志中 `error_msg` 记录超时 |

## 5. 验收标准

- [ ] 所有 TC-P 用例通过
- [ ] 所有 TC-P-E 异常用例通过
- [ ] fixed 模式下客户端 key 不可达上游
- [ ] passthrough 模式下客户端 key 原样到达上游
- [ ] 所有代理请求（含错误）均写入 ClickHouse 日志
- [ ] SSE 流数据实时转发，响应体完整
