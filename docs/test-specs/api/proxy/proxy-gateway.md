# 代理转发 — API 测试用例

> 日期：2026-06-16
> 关联需求：[gateway-proxy](../../../requirements/proxy/gateway-proxy.md)
> 关联方案：[runtime](../../../tech-specs/proxy/runtime.md)

## 1. 覆盖接口

`POST /gateway/:pathPrefix/*`、`GET /gateway/:pathPrefix/*`

验证反向代理核心功能：路由匹配、认证头替换/透传、SSE 流式转发、上游错误处理、ClickHouse 日志写入、并发处理。

## 2. 测试环境

- 测试数据库（PostgreSQL），每次测试后清理 `upstream_llm`、`gateway_instance` 表
- 测试 ClickHouse，每次测试后清理 `request_log`
- 使用 nock mock 上游 LLM 服务响应

## 3. 测试用例

### 3.1 路由匹配

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|---|
| TC-P-route-not-found | 访问不存在的实例 | POST | `/gateway/nonexistent/v1/chat/completions` | — | `{"model":"gpt-4"}` | 502 | `{"detail":"Instance not found"}` |

### 3.2 认证模式 — fixed（网关代持 Key）

> 前置：创建 upstream（`protocol: "openai"`, `base_url: "https://api.openai.com"`, `api_key: "sk-upstream-key"`）和 instance（`auth_mode: "fixed"`）。路径中 `:prefix` 为创建 instance 后自动生成的 `pathPrefix`。

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|---|
| TC-P-auth-fixed-openai | OpenAI 协议，fixed 模式替换 Authorization 头 | POST | `/gateway/:prefix/v1/chat/completions` | `Authorization: Bearer client-key-should-be-replaced` | `{"model":"gpt-4","messages":[{"role":"user","content":"hi"}]}` | 200 | 上游收到 `Authorization: Bearer sk-upstream-key`，客户端 key 已被替换 |
| TC-P-auth-fixed-anthropic | Anthropic 协议，fixed 模式设置 x-api-key 头 | POST | `/gateway/:prefix/v1/messages` | `x-api-key: client-key-should-be-replaced` | `{"model":"claude-3","max_tokens":100,"messages":[{"role":"user","content":"hi"}]}` | 200 | 上游收到 `x-api-key: sk-ant-upstream-key` |

> TC-P-auth-fixed-anthropic 前置：upstream `protocol: "anthropic"`, `base_url: "https://api.anthropic.com"`, `api_key: "sk-ant-upstream-key"`。

### 3.3 认证模式 — passthrough（透传客户端 Key）

> 前置：创建 upstream（`protocol: "anthropic"`, `base_url: "https://api.anthropic.com"`, `api_key: "sk-upstream-key"`）和 instance（`auth_mode: "passthrough"`）。

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|---|
| TC-P-auth-passthrough | Anthropic 协议，透传 Authorization 头 | POST | `/gateway/:prefix/v1/messages` | `Authorization: Bearer client-original-key` | `{"model":"claude-3","messages":[{"role":"user","content":"hi"}]}` | 200 | 上游收到原始 `Authorization: Bearer client-original-key`，未被替换 |

### 3.4 上游错误处理

> 前置：创建 upstream（`protocol: "openai"`, `base_url` 依场景，`api_key: "sk-test"`）和 instance（`auth_mode: "passthrough"`）。

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|---|
| TC-P-upstream-error-500 | 上游返回 500 | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4"}` | 500 | 错误状态码透传，响应体为上游错误内容 |
| TC-P-upstream-unreachable | 上游不可达（连接拒绝） | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4"}` | 502 | 网关错误响应 |

> TC-P-upstream-unreachable 前置：upstream `base_url: "https://down.example.com"`，mock 返回 `ECONNREFUSED`。

### 3.5 SSE 流式转发

> 前置：创建 upstream（`protocol: "openai"`, `base_url: "https://api.openai.com"`, `api_key: "sk-test"`）和 instance（`auth_mode: "passthrough"`）。

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期状态码 | 预期响应 |
|---|---|---|---|---|---|---|---|
| TC-P-sse-stream-forward | 转发 SSE 流 | POST | `/gateway/:prefix/v1/chat/completions` | `Accept: text/event-stream` | `{"model":"gpt-4","stream":true}` | 200 | 响应体包含 `data:` 行和 `[DONE]` 标记 |

> Mock 上游返回 `Content-Type: text/event-stream`，SSE 数据：
> ```
> data: {"choices":[{"delta":{"content":"Hello"}}]}
> data: {"choices":[{"delta":{"content":" World"}}]}
> data: [DONE]
> ```

### 3.6 ClickHouse 日志记录

> 前置：创建 upstream（`protocol: "openai"`, `api_key: "sk-log-test"`）和 instance（`auth_mode: "passthrough"`）。

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期写入 |
|---|---|---|---|---|---|---|
| TC-P-log-success | 成功请求写入日志 | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4","messages":[{"role":"user","content":"log test"}]}` | ClickHouse 1 条记录，`status_code=200`，含 `instance_id`、`method`、`upstream_name` |
| TC-P-log-upstream-error | 上游错误写入日志 | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4"}` | ClickHouse 1 条记录，`status_code=500` |
| TC-P-log-connection-error | 连接失败写入日志含错误信息 | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4"}` | ClickHouse 1 条记录，`status_code=502`，`error_msg` 非空 |

> TC-P-log-upstream-error 前置：mock 上游返回 500。TC-P-log-connection-error 前置：upstream `base_url: "https://down.example.com"`，mock 返回 `ECONNREFUSED`。

### 3.7 并发请求

> 前置：创建 upstream（`protocol: "openai"`, `base_url: "https://api.openai.com"`, `api_key: "sk-concurrent"`）和 instance（`auth_mode: "fixed"`）。

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期结果 |
|---|---|---|---|---|---|---|
| TC-P-concurrent-requests | 同一实例 3 个并发请求 | POST | `/gateway/:prefix/v1/chat/completions` | `Authorization: Bearer client-key-1`<br>`Authorization: Bearer client-key-2`<br>`Authorization: Bearer client-key-3` | `{"model":"gpt-4","messages":[{"role":"user","content":"request 1"}]}`<br>`{"model":"gpt-4","messages":[{"role":"user","content":"request 2"}]}`<br>`{"model":"gpt-4","messages":[{"role":"user","content":"request 3"}]}` | 全部返回 200，ClickHouse 有 3 条独立日志 |

## 4. 边界与异常

| 编号 | 场景 | 方法 | 路径 | 请求头 | 请求体 | 预期状态码 | 预期行为 |
|---|---|---|---|---|---|---|---|
| TC-P-body-nested-forward | JSON 嵌套结构原文转发 | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4","messages":[{"role":"user","content":"hello"}],"metadata":{"nested":{"level":3}}}` | 200 | 上游收到的 body 与客户端发送完全一致（含嵌套结构） |
| TC-P-timeout | 超时处理 | POST | `/gateway/:prefix/v1/chat/completions` | — | `{"model":"gpt-4"}` | 504 | 日志中 `error_msg` 记录超时信息 |

> TC-P-timeout 前置：mock 上游响应时间超过配置的超时阈值。

## 5. 验收标准

- [ ] 所有 TC-P 用例通过
- [ ] 所有 TC-P-E 异常用例通过
- [ ] fixed 模式下客户端 key 不可达上游
- [ ] passthrough 模式下客户端 key 原样到达上游
- [ ] 所有代理请求（含错误）均写入 ClickHouse 日志
- [ ] SSE 流数据实时转发，响应体完整
