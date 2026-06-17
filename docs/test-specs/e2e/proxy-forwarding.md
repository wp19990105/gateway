# 代理转发 — E2E 测试场景

> 日期：2026-06-16
> 关联需求：[gateway-proxy](../../requirements/proxy/gateway-proxy.md)
> 关联方案：[runtime](../../tech-specs/proxy/runtime.md)

## 1. 场景概述

验证网关反向代理的端到端行为：路由匹配、认证模式（fixed/passthrough）、上游错误透传、SSE 流式转发、请求体转发、ClickHouse 日志写入。

## 2. 前置条件

- 启动完整 E2E 环境：backend、frontend、test-postgres、test-clickhouse、mock-upstream
- mock-upstream 提供可编程的模拟 LLM 响应和请求检查端点
- 每次测试前通过 `resetAll()` 清空所有数据

## 3. 测试场景

### 3.1 路由匹配 — 实例不存在 [E2E-PROXY-route-not-found]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 直接请求不存在的实例路径 `/gateway/nonexistent-0000/chat/completions` | 返回 502，响应体 `detail` 包含 "not found" |

### 3.2 认证模式 — fixed（网关代持 Key） [E2E-PROXY-auth-fixed]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 通过 admin API 创建 fixed 模式的上游和实例 | 数据就绪 |
| 2 | 通过网关代理发送请求，`Authorization: Bearer client-should-be-replaced` | 返回 200 |
| 3 | 检查 mock-upstream 收到的请求头 | `Authorization` 被替换为上游的 `sk-test-key-12345`，不含客户端原始 key |

### 3.3 认证模式 — passthrough（透传 Key） [E2E-PROXY-auth-passthrough]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 通过 admin API 创建 passthrough 模式的上游和实例 | 数据就绪 |
| 2 | 通过网关代理发送请求，`Authorization: Bearer client-key-98765` | 返回 200 |
| 3 | 检查 mock-upstream 收到的请求头 | `Authorization` 仍为 `Bearer client-key-98765`，未被替换 |

### 3.4 上游错误透传 [E2E-PROXY-upstream-error]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 配置 mock-upstream 对 `/error-path` 返回 500 | mock 规则生效 |
| 2 | 创建实例并请求 `/gateway/:prefix/error-path` | 返回 500，响应体为 `{"error":"internal"}` |

### 3.5 上游不可达 [E2E-PROXY-upstream-unreachable]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 创建上游指向不存在的主机 `http://nonexistent-host:9999` | 数据就绪 |
| 2 | 创建实例并发起请求 | 返回 502 |
| 3 | 查询日志 API `status_code=502` | 日志中存在该请求记录，`error_msg` 非空 |

### 3.6 SSE 流式转发 [E2E-PROXY-sse-stream]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 创建实例，请求 mock-upstream 的 `/sse` 端点，`Accept: text/event-stream` | 返回 200 |
| 2 | 检查响应头 | `content-type` 包含 `text/event-stream` |
| 3 | 检查响应体 | 包含多条 `data:` 行，最终包含 `[DONE]`，至少 3 条 data 事件 |

### 3.7 请求体逐字转发 [E2E-PROXY-body-forward]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 通过网关发送含自定义字段 `{"custom":"payload-123"}` 的 POST 请求 | 返回 200 |
| 2 | 检查 mock-upstream 记录的请求体 | 包含原始 payload `"payload-123"`，未被修改 |

### 3.8 GET 请求转发 [E2E-PROXY-get-request]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 通过网关发送 GET 请求到 `/gateway/:prefix/models` | 返回 200，响应体为 mock-upstream 的 JSON 响应 |

### 3.9 ClickHouse 日志写入 [E2E-PROXY-clickhouse-log]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 创建实例并发起代理请求 | 请求成功 |
| 2 | 轮询日志 API 直到 ClickHouse 写入完成 | 日志中存在该请求记录，含正确的 `method`、`status_code`、`upstream_name` |

## 4. 关键断言

- [ ] fixed 模式下客户端原始 key 不可达上游
- [ ] passthrough 模式下客户端 key 原样到达上游
- [ ] 上游错误状态码正确透传到客户端
- [ ] 连接失败返回 502，日志记录错误信息
- [ ] SSE 流实时转发，数据完整
- [ ] 每个代理请求（成功或失败）均在 ClickHouse 有完整日志

## 5. 验收标准

- [ ] 所有场景步骤通过
- [ ] 关键断言全部满足
