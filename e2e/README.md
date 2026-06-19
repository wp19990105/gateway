# E2E 测试


## mock-upstream 详解

mock-upstream 是纯 Node.js HTTP 服务器，**零依赖**，完整模拟上游 LLM 提供商的行为：

### 默认行为
- 任何未匹配的路径返回 **OpenAI 格式** `chat.completion` JSON，状态码 200
- `/sse*` 路径自动返回 **SSE 流式响应**（5 个 chunk，含 `[DONE]`）

### 控制 API (`/__control/*`)

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET` | `/__control/health` | 健康检查，返回 `{"status":"ok"}` |
| `GET` | `/__control/requests` | 获取所有已记录的请求（方法、URL、头、body、时间戳） |
| `DELETE` | `/__control/requests` | 清空请求记录 |
| `POST` | `/__control/responses` | 配置自定义响应规则（见下方） |
| `DELETE` | `/__control/responses` | 重置所有响应规则 |

### 自定义响应规则

```json
{
  "pathPattern": "/error-path",
  "statusCode": 500,
  "body": "{\"error\":\"internal\"}",
  "headers": {},
  "delayMs": 0,
  "contentType": "application/json"
}
```

路径匹配优先级：精确匹配 → glob 匹配 → SSE 匹配 → 默认规则。
