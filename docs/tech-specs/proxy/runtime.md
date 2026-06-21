# 代理运行时架构设计

> 日期：2026-06-15
> 关联需求：[gateway-proxy](../../requirements/proxy/gateway-proxy.md)

## 1. 问题描述

AI 应用需要对接多个 LLM 提供商（OpenAI 兼容、Anthropic 兼容），各提供商的 API 认证方式和 Base URL 各不相同。网关作为反向代理需要统一处理认证头替换、URL 路由拼接、流式响应透传，并完整记录所有流量用于审计。

## 2. 方案设计

### 2.1 请求流程总览

```
AI 应用 ──POST /gateway/{instanceId}/v1/chat/completions──→ 网关 backend
  │
  ├── 1. 根据 instanceId 查找 gateway_instance
  │      JOIN upstream_llm 获取上游配置
  │
  ├── 2. 认证处理（auth_mode）
  │      • fixed:      网关替换为数据库中的 upstream.api_key
  │      • passthrough: 原样转发客户端的认证头
  │
  ├── 3. 构造目标 URL = upstream.baseUrl + 剩余路径（兼容 V1 去重逻辑） + query string
  │      转发请求体为原始 Buffer（不做 JSON 解析，保持协议透明）
  │
  ├── 4. 根据 Content-Type 分流处理响应
  │      • text/event-stream → 流式透传（reply.raw.write），收集所有 chunk
  │      • 其他               → 完整读取后返回
  │
  └── 5. 无论成功/失败，异步写入 request_log 到 ClickHouse
         • 记录原始请求行/头/体、响应行/头/体、耗时、错误信息
         • 区分 caller 视角和 upstream 视角的 HTTP 行
```

### 2.2 路由匹配

请求路径 `POST /gateway/{instanceId}/...`，网关解析 `instanceId` 查找对应实例并获取上游信息。未匹配到实例返回 502。

### 2.3 请求 URL 构造

#### 概念定义

上游 `baseUrl` 解析为两部分：

| 概念 | 说明 | 示例 |
|---|---|---|
| `origin` | 协议 + 主机名（含端口） | `https://api.openai.com` |
| `basePath` | `baseUrl` 中的路径部分，去掉末尾 `/` | `/v1` |

`instanceId` 之后的部分称为 `remainingPath`。

#### 拼接公式

```
targetUrl = origin + basePath + remainingPath
```

#### 去重规则

若 `remainingPath` 以 `basePath` 去掉首 `/` 后的字符串开头，视为重叠，自动去除 `remainingPath` 中的重复前缀。

| baseUrl | 请求路径 | remainingPath | 去重后 targetUrl |
|---|---|---|---|
| `https://api.openai.com` | `/gateway/foo/v1/chat/completions` | `v1/chat/completions` | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com/v1` | `/gateway/foo/v1/chat/completions` | `v1/chat/completions`（去重后 `chat/completions`） | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com/v1` | `/gateway/foo/v2/models` | `v2/models`（不触发去重） | `https://api.openai.com/v1/v2/models` |

> 详细决策见 [ADR-001：代理请求 URL 路径去重](../../decisions/ADR-001-代理请求URL路径去重.md)。

### 2.4 认证模式

#### fixed 模式

**OpenAI 协议：** 始终转发 `Authorization: Bearer {upstream.api_key}`。

**Anthropic 协议：** 根据客户端实际使用的认证头类型对应替换：

| 客户端请求头 | 转发头 |
|---|---|
| `Authorization` | `Authorization: Bearer {api_key}` |
| `x-api-key` | `x-api-key: {api_key}` |
| 两者均无 | `x-api-key: {api_key}`（默认） |

#### passthrough 模式

原样转发客户端认证头，不做任何修改。

### 2.5 响应处理

#### 流式响应（`Content-Type: text/event-stream`）

- 通过 `reply.raw` 逐 chunk 透传，不缓存完整响应体
- 透传完成后收集所有 chunk 拼接为完整字符串写入日志
- Nginx 对 `/gateway/*` 路径需关闭 proxy buffering

#### 非流式响应

完整读取响应体，返回客户端后写入日志。

#### 响应头处理

移除 `content-encoding` 和 `transfer-encoding` 头，避免 Nginx 缓冲干扰。

### 2.6 错误码映射

| 场景 | HTTP 状态码 |
|---|---|
| 实例未找到 | 502 |
| 上游连接失败（非瞬时） | 502 |
| 请求超时（240s） | 504 |
| 上游返回错误 | 透传上游状态码 |

### 2.7 瞬时错误重试

网关对上游请求的瞬时 DNS 错误（`EAI_AGAIN`）自动重试，减少因 DNS 临时抖动导致的 502 误报。

#### 重试策略

```
EAI_AGAIN 发生 → 等待 50ms → 重试 → 成功 ✓
                             → 仍失败 → 等待 100ms → 重试
```

| 参数 | 默认值 | 说明 |
|---|---|---|
| `UPSTREAM_RETRY_COUNT` | 2 | 最大重试次数（0 禁用） |
| 退避算法 | 50ms × 2^attempt | 指数退避，第 1 次 50ms，第 2 次 100ms |

#### 重试判定

仅对 **`EAI_AGAIN`**（DNS 临时解析失败）自动重试。以下**不重试**：

- 超时（`TimeoutError`）— 客户端已在等待，重试无意义
- 域名不存在（`ENOTFOUND`）— 永久性错误
- 连接被拒（`ECONNREFUSED`）— 上游端口未开放
- 上游 HTTP 错误（5xx）— 透传状态码，由调用方决定

#### 超时倒计时

每次重试使用独立的 `AbortSignal.timeout(upstreamTimeoutMs)`，超时倒计时从每次尝试开始时重新计算，避免重试消耗总超时预算。

#### 请求体安全

重试时重新创建 `Uint8Array` 副本，确保原始 Buffer 数据安全。不支持 `ReadableStream` 请求体的重试（网关当前仅使用 Buffer）。

### 2.8 日志策略

- 所有请求（含错误）均异步写入 ClickHouse，不阻塞代理响应
- 请求体以字符串形式存储，不做 JSON 解析（不解构为对象）
- 写入失败静默处理，保证代理可用性优先

### 2.9 其他行为细节

#### 客户端 IP 提取

按优先级依次尝试：`x-forwarded-for`（取第一个逗号分隔的值）→ `x-real-ip` → `request.ip`（直连 IP）。

#### 请求 ID

每条日志生成独立的 `request_id`（UUID v4），用于日志详情查询和关联分析。

#### Host 头剥离

转发请求到上游时始终移除客户端传入的 `Host` 头，由 fetch 根据目标 URL 自动设置。

#### 重定向策略

`redirect: "manual"`，不自动跟随上游返回的 3xx 重定向，由上游直接返回给调用方。

#### 支持的 HTTP 方法

`GET`、`POST`、`PUT`、`DELETE`、`PATCH`、`OPTIONS` — 覆盖 OpenAI 和 Anthropic API 的全部常用方法。

#### 会话 ID 提取

当网关实例启用 `analysisConfig.enabled` 时，代理会从请求头中提取 `analysisConfig.sessionHeaderName` 指定的头值作为 `session_id`，写入 ClickHouse 日志供会话分析使用。未启用或未配置则 `session_id` 为空字符串。

## 3. 风险与约束

- **超时覆盖不全**：240s 默认超时对极长推理（如大型 batch）可能不足，后续可通过实例级超时配置支持
- **响应头裁剪副作用**：移除 `content-encoding` 后客户端可能预期收到压缩响应，实际收到未压缩内容
- **请求体大小无上限**：当前未限制请求体大小，超大 payload 可能导致内存耗尽
- **单实例单上游**：当前一个网关实例只能关联一个上游，无法实现多上游负载均衡或 fallback
- **重试范围有限**：当前仅对 `EAI_AGAIN` 重试，不重试连接被拒（`ECONNREFUSED`）和上游 HTTP 5xx 错误，适用大多数场景但对偶发性网络抖动覆盖不够全面
