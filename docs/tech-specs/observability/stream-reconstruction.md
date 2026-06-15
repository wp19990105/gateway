# 流式响应还原 — 技术方案
> 日期：2025-06-13
> 关联：[requirements/observability/stream-reconstruction.md](../../requirements/observability/stream-reconstruction.md)

## 1. 实现位置

| 位置 | 文件 | 用途 |
|---|---|---|
| 后端 | `backend/src/timeline.ts` | 轻量版，供 timeline 计算使用 |
| 前端 | `frontend/src/utils/streamReconstruction.ts` | 完整版，供 UI 展示使用 |

后端版本仅解析 `data:` 行，不处理 `event:` 类型；前端版本处理完整 SSE 协议。

## 2. 流式响应检测

`isStreamingResponse(headersJson, body?)` — 前端 `streamReconstruction.ts:590`:

1. 解析响应头 JSON，检查 `content-type` 是否包含 `text/event-stream`
2. 兜底：检查 body 是否匹配 `/\ndata:\s*\{/m`

## 3. SSE 解析

### 3.1 前端完整版 (`parseSSE`, streamReconstruction.ts:84)

- 按 `\n\n` 分割事件块
- 每个事件块内解析 `event:` 和 `data:` 行
- 排除 `[DONE]` 标记
- 保留 `raw` 字段（原始事件块）用于调试

### 3.2 后端轻量版 (`parseSSE`, timeline.ts:408)

- 仅提取 `data:` 行，排除 `[DONE]`
- 不处理 `event:` 行

## 4. 协议检测

`detectProtocol(events, path?)` — 前端 `streamReconstruction.ts:127`:

1. 优先通过请求路径判断：`/chat/completions` → openai，`/messages` → anthropic
2. 兜底通过第一个可解析事件的特征判断：
   - `object: "chat.completion.chunk"` 或 `choices` 数组 → OpenAI
   - `type: "message_start"` 等 → Anthropic

## 5. OpenAI 流式还原

### 5.1 目标结构

```json
{
  "id": "...",
  "object": "chat.completion",
  "created": 123,
  "model": "...",
  "system_fingerprint": "...",
  "choices": [{
    "index": 0,
    "message": { "role": "assistant", "content": "...", "tool_calls": [...] },
    "finish_reason": "stop"
  }],
  "usage": { ... }
}
```

### 5.2 字段恢复

| 字段 | 来源 |
|---|---|
| id, created, model, system_fingerprint | 第一个有值的 chunk |
| choices[].message.role | delta.role（通常仅首 chunk 出现） |
| choices[].message.content | delta.content 字符串累积拼接 |
| choices[].finish_reason | 最后一个有值的 chunk |
| usage | usage chunk（存在则保留，否则不生成此字段） |

### 5.3 Tool Call 合并

- 按 `index` 维护 choicesMap，每个 choice 内部按 `index` 维护 toolCallMap
- `function.name` 和 `function.arguments` 均为增量字符串拼接
- 最终 `arguments` 保持为字符串，**不做** `JSON.parse`（与 OpenAI 官方协议一致）

## 6. Anthropic 流式还原

### 6.1 目标结构

```json
{
  "id": "...",
  "type": "message",
  "role": "assistant",
  "content": [{ "type": "text", "text": "..." }, { "type": "tool_use", ... }],
  "model": "...",
  "stop_reason": "end_turn",
  "usage": { ... }
}
```

### 6.2 事件驱动状态机

| 事件 | 处理 |
|---|---|
| `message_start` | 提取 message.id, model, role, usage |
| `content_block_start` | 按 index 初始化 content block（text / thinking / tool_use） |
| `content_block_delta` | 按 delta.type 累积：`text_delta` → text, `thinking_delta` → thinking, `signature_delta` → signature, `input_json_delta` → tool_use.input |
| `content_block_stop` | 记录 block 结束（前端标记，后端忽略） |
| `message_delta` | 提取 stop_reason, stop_sequence, usage |
| `message_stop` | 标记流结束（仅前端） |
| `ping` | 忽略（仅前端） |

### 6.3 Content Block 类型

- `text`：累积 `text` 字段
- `thinking`：累积 `thinking` + `signature` 字段
- `tool_use`：`input` 先以字符串累积 `partial_json`，**后处理尝试 `JSON.parse`**（与 OpenAI 不同，Anthropic 的 input 预期为 JSON 对象）
- 未知类型：保留全部原始字段，兼容未来扩展

### 6.4 后处理

- 尝试将 `tool_use` block 的 `input` 从字符串 parse 为 JSON 对象
- parse 失败保留原始字符串并记录错误
- 过滤空占位 block

## 7. 不完整流处理

- 前端：部分 chunk JSON parse 失败时记录错误，继续处理后续 chunk
- 结果设置 `_incomplete: true` 标记
- 前端 UI 显示"不完整"警告标签

## 8. 数据流

```
ClickHouse response_body (原始 SSE 文本)
  → 后端 API 返回原始 body
  → 前端 reconstructStream() 实时还原
  → UI 展示
```

前后端各有一份重建逻辑：后端用于生成 timeline 事件，前端用于 Response Body 的 Raw/Reconstructed 视图切换。两者互不依赖。
