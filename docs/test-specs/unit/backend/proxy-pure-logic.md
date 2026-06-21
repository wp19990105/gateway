# Proxy 纯逻辑 + 工具函数 — 后端单元测试用例

> 日期：2025-06-19
> 关联技术方案：[runtime](../../../tech-specs/proxy/runtime.md)
> 测试工具：vitest

## 1. 被测函数

| 函数 | 所在文件 | 说明 |
|---|---|---|
| `extractClientIp` | `src/utils/proxy-helpers.ts` | 从请求头提取客户端 IP |
| `buildTargetUrl` | `src/utils/proxy-helpers.ts` | 拼接上游目标 URL |
| `filterProxyHeaders` | `src/utils/proxy-helpers.ts` | 过滤并规范化请求头 |
| `applyAuthMode` | `src/utils/proxy-helpers.ts` | 按认证模式替换认证头 |
| `decodeRequestBody` | `src/utils/proxy-helpers.ts` | 解码 Buffer 请求体为字符串 |
| `filterResponseHeaders` | `src/utils/proxy-helpers.ts` | 过滤响应头 |
| `formatProxyError` | `src/utils/proxy-helpers.ts` | 格式化代理错误信息 |
| `isTransientError` | `src/utils/proxy-helpers.ts` | 判断是否为瞬时 DNS 错误（EAI_AGAIN） |
| `fetchWithRetry` | `src/utils/proxy-helpers.ts` | 带瞬时错误重试的 fetch 封装 |
| `extractSessionId` | `src/utils/proxy-helpers.ts` | 从请求头提取会话 ID |
| `maskApiKey` | `src/routes/admin.ts` | API Key 掩码为固定字符串 |
| `maskUpstreamApiKey` | `src/routes/admin.ts` | 掩码上游对象中的 apiKey 字段 |
| `extractModelFromBody` | `src/clickhouse.ts` | 从请求体 JSON 中提取 model 字段 |

## 2. 测试用例

### 2.1 extractClientIp

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-client-ip-forwarded | x-forwarded-for 链 | "1.2.3.4, 5.6.7.8" | "1.2.3.4" |
| UT-BE-PROXY-client-ip-real-ip | 降级到 x-real-ip | x-real-ip="10.0.0.1" | "10.0.0.1" |
| UT-BE-PROXY-client-ip-remote | 最终降级到 remoteIp | remoteIp="192.168.1.1" | "192.168.1.1" |
| UT-BE-PROXY-client-ip-empty | 全部为空 | 全部 undefined | "" |

### 2.2 buildTargetUrl

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-url-simple | 拼接 baseUrl + 路径 | api.openai.com/v1 + chat/completions | 完整 URL |
| UT-BE-PROXY-url-with-query | 拼接含 query string | 请求 URL 含 ?model=gpt-4 | query string 附加到目标 URL |
| UT-BE-PROXY-url-overlapping-path | 处理路径重叠 | baseUrl 和 remainingPath 部分重叠 | 正确去重拼接 |
| UT-BE-PROXY-url-no-base-path | 无 base path 的情况 | baseUrl 不含路径 | 直接拼接 |

### 2.3 filterProxyHeaders

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-headers-filter | 去掉 host、展平多值头 | host + 多值 accept | 无 host，accept 展平为逗号分隔 |
| UT-BE-PROXY-headers-undefined | 跳过 undefined 值 | 含 x-custom: undefined | 不包含该字段 |

### 2.4 applyAuthMode

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-auth-passthrough | 透传模式不修改 | passthrough | 头保持不变 |
| UT-BE-PROXY-auth-fixed-openai | OpenAI fixed 替换 Authorization | fixed + openai | authorization=Bearer sk-upstream |
| UT-BE-PROXY-auth-fixed-anthropic-auth | Anthropic 替换 Authorization | fixed + anthropic + 带 authorization | authorization 被替换 |
| UT-BE-PROXY-auth-fixed-anthropic-x-api-key | Anthropic 替换 x-api-key | fixed + anthropic + 带 x-api-key | x-api-key 被替换 |
| UT-BE-PROXY-auth-fixed-anthropic-default | Anthropic 无认证头时默认 | fixed + anthropic + 空头 | 自动加上 x-api-key |
| UT-BE-PROXY-auth-immutable | 不修改原始对象 | fixed | 原始 headers 不变 |

### 2.5 decodeRequestBody

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-decode-valid | 正常 UTF-8 Buffer | Buffer.from('{"model":"gpt-4"}') | 正确解码的字符串 |
| UT-BE-PROXY-decode-empty | 空输入 | undefined 或空 Buffer | "" |

### 2.6 filterResponseHeaders

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-resp-headers | 去掉编码相关头 | 含 content-encoding、transfer-encoding | 两者被移除，其他保留 |

### 2.7 formatProxyError

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-error-timeout | 超时错误 | TimeoutError | statusCode 504，含 "timeout" |
| UT-BE-PROXY-error-connection | 连接错误 | fetch failed | statusCode 502，含错误消息 |
| UT-BE-PROXY-error-unknown | 未知错误 | 非 Error 对象 | statusCode 502，含 "Unknown error" |

### 2.8 isTransientError

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-retry-detects-eai-again | 检测 cause 中的 EAI_AGAIN | cause=new Error("getaddrinfo EAI_AGAIN ...") | true |
| UT-BE-PROXY-retry-detects-eai-again-msg | 检测根消息中的 EAI_AGAIN | Error("getaddrinfo EAI_AGAIN ...") | true |
| UT-BE-PROXY-retry-non-transient-enotfound | ENOTFOUND 非瞬时 | cause=new Error("getaddrinfo ENOTFOUND ...") | false |
| UT-BE-PROXY-retry-non-transient-refused | ECONNREFUSED 非瞬时 | cause=new Error("connect ECONNREFUSED ...") | false |
| UT-BE-PROXY-retry-non-transient-non-error | 非 Error 输入 | "string" / null | false |

### 2.9 fetchWithRetry

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-retry-success-once | 首次成功无重试 | 正常响应 | 返回 200，fetch 调用 1 次 |
| UT-BE-PROXY-retry-dns-recover | EAI_AGAIN 后重试成功 | 第 1 次 EAI_AGAIN，第 2 次 200 | 返回 200，fetch 调用 2 次 |
| UT-BE-PROXY-retry-dns-exhausted | EAI_AGAIN 重试耗尽 | 始终 EAI_AGAIN，retryCount=1 | 抛出错误，fetch 调用 2 次 |
| UT-BE-PROXY-retry-skip-non-transient | 非瞬时错误不重试 | ENOTFOUND | 抛出错误，fetch 调用 1 次 |
| UT-BE-PROXY-retry-skip-timeout | 超时不重试 | TimeoutError | 抛出超时，fetch 调用 1 次 |

### 2.10 extractSessionId

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-PROXY-session-extract | 正常提取 | enabled=true + header 存在 | 返回 header 值 |
| UT-BE-PROXY-session-disabled | 分析未启用 | enabled=false | "" |
| UT-BE-PROXY-session-null-config | 配置为 null | config=null | "" |
| UT-BE-PROXY-session-array | 头值为数组 | 取第一项 | "sess-1" |

### 2.11 工具函数

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-ADMIN-mask-api-key | maskApiKey 总是返回固定值 | 任意 key | "******" |
| UT-BE-ADMIN-mask-upstream | maskUpstreamApiKey 掩码并保留其他字段 | 含 apiKey 的上游对象 | apiKey 变为 "******" |
| UT-BE-ADMIN-mask-upstream-no-key | 处理无 apiKey 的对象 | 不含 apiKey | 新增 apiKey="******" |
| UT-BE-CLICK-extract-model-valid | 正常提取 model | {"model":"gpt-4"} | "gpt-4" |
| UT-BE-CLICK-extract-model-empty | 空或非法输入 | "" 或 "not json" | "" |
| UT-BE-CLICK-extract-model-no-model | 无 model 字段 | {"messages":[]} | "" |

## 3. 验收标准

- [ ] 所有 UT-BE-PROXY、UT-BE-ADMIN、UT-BE-CLICK 用例通过
- [ ] 每个函数覆盖正常路径和边界情况
- [ ] 函数不修改输入参数（不可变性）
