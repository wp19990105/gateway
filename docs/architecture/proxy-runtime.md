# 代理运行时架构设计

> 状态：已实现
> 日期：2025-06-13
> 关联：[gateway-proxy](../requirements/proxy/gateway-proxy.md)

## 1. 路由匹配

请求路径 `POST /gateway/{pathPrefix}/...`，网关解析 `pathPrefix` 查找对应实例并获取上游信息。未匹配到实例返回 502。

## 2. 请求 URL 构造

### 2.1 概念定义

上游 `baseUrl` 解析为两部分：

| 概念 | 说明 | 示例 |
|---|---|---|
| `origin` | 协议 + 主机名（含端口） | `https://api.openai.com` |
| `basePath` | `baseUrl` 中的路径部分，去掉末尾 `/` | `/v1` |

`pathPrefix` 之后的部分称为 `remainingPath`。

### 2.2 拼接公式

```
targetUrl = origin + basePath + remainingPath
```

### 2.3 去重规则

若 `remainingPath` 以 `basePath` 去掉首 `/` 后的字符串开头，视为重叠，自动去除 `remainingPath` 中的重复前缀。

| baseUrl | 请求路径 | remainingPath | 去重后 targetUrl |
|---|---|---|---|
| `https://api.openai.com` | `/gateway/foo/v1/chat/completions` | `v1/chat/completions` | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com/v1` | `/gateway/foo/v1/chat/completions` | `v1/chat/completions`（去重后 `chat/completions`） | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com/v1` | `/gateway/foo/v2/models` | `v2/models`（不触发去重） | `https://api.openai.com/v1/v2/models` |

> 详细决策见 [ADR-001：代理请求 URL 路径去重](../decisions/ADR-001-代理请求URL路径去重.md)。

## 3. 认证模式

### 3.1 fixed 模式

**OpenAI 协议：** 始终转发 `Authorization: Bearer {upstream.api_key}`。

**Anthropic 协议：** 根据客户端实际使用的认证头类型对应替换：

| 客户端请求头 | 转发头 |
|---|---|
| `Authorization` | `Authorization: Bearer {api_key}` |
| `x-api-key` | `x-api-key: {api_key}` |
| 两者均无 | `x-api-key: {api_key}`（默认） |

### 3.2 passthrough 模式

原样转发客户端认证头，不做任何修改。

## 4. 响应处理

### 4.1 流式响应（`Content-Type: text/event-stream`）

- 通过 `reply.raw` 逐 chunk 透传，不缓存完整响应体
- 透传完成后收集所有 chunk 拼接为完整字符串写入日志
- Nginx 对 `/gateway/*` 路径需关闭 proxy buffering

### 4.2 非流式响应

完整读取响应体，返回客户端后写入日志。

### 4.3 响应头处理

移除 `content-encoding` 和 `transfer-encoding` 头，避免 Nginx 缓冲干扰。

## 5. 错误码映射

| 场景 | HTTP 状态码 |
|---|---|
| 实例未找到 | 502 |
| 上游连接失败 | 502 |
| 请求超时（240s） | 504 |
| 上游返回错误 | 透传上游状态码 |

## 6. 日志策略

- 所有请求（含错误）均异步写入 ClickHouse，不阻塞代理响应
- 请求体以 Buffer 格式写入，不做 JSON 解析
- 写入失败静默处理，保证代理可用性优先
