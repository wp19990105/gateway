# 流式响应还原 — 技术方案
> 日期：2026-06-15
> 关联：[requirements/observability/log-audit.md](../../requirements/observability/log-audit.md)

## 1. 问题描述

LLM 的流式响应以 SSE（Server-Sent Events）格式返回，原始文本由多个 `data:` 事件块组成，可读性差。运营人员在日志详情中需要查看还原后的非流式 JSON 格式（如 OpenAI 的 `chat.completion` 对象或 Anthropic 的 Message Response），以便快速理解 LLM 的完整输出。

## 2. 方案设计

### 2.1 实现位置

前后端各有一份流式还原逻辑，互不依赖：

- **后端**：轻量版，仅解析 `data:` 行，供 timeline 计算使用
- **前端**：完整版，处理完整 SSE 协议（含 `event:` 类型），供 UI 展示使用

### 2.2 流式响应检测

`isStreamingResponse(headersJson, body?)`：

1. 解析响应头 JSON，检查 `content-type` 是否包含 `text/event-stream`
2. 兜底：检查 body 是否匹配 `/\ndata:\s*\{/m`

### 2.3 SSE 解析

#### 前端完整版 (`parseSSE`)

- 按 `\n\n` 分割事件块
- 每个事件块内解析 `event:` 和 `data:` 行
- 排除 `[DONE]` 标记
- 保留 `raw` 字段（原始事件块）用于调试

#### 后端轻量版 (`parseSSE`)

- 仅提取 `data:` 行，排除 `[DONE]`
- 不处理 `event:` 行

### 2.4 协议检测

`detectProtocol(events, path?)`：

1. 优先通过请求路径判断：`/chat/completions` → openai，`/messages` → anthropic
2. 兜底通过第一个可解析事件的特征判断：
   - `object: "chat.completion.chunk"` 或 `choices` 数组 → OpenAI
   - `type: "message_start"` 等 → Anthropic

### 2.5 OpenAI 流式还原

#### 目标结构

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

#### 字段恢复

| 字段 | 来源 |
|---|---|
| id, created, model, system_fingerprint | 第一个有值的 chunk |
| choices[].message.role | delta.role（通常仅首 chunk 出现） |
| choices[].message.content | delta.content 字符串累积拼接 |
| choices[].finish_reason | 最后一个有值的 chunk |
| usage | usage chunk（存在则保留，否则不生成此字段） |

#### Tool Call 合并

- 按 `index` 维护 choicesMap，每个 choice 内部按 `index` 维护 toolCallMap
- `function.name` 和 `function.arguments` 均为增量字符串拼接
- 最终 `arguments` 保持为字符串，**不做** `JSON.parse`（与 OpenAI 官方协议一致）

### 2.6 Anthropic 流式还原

#### 目标结构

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

#### 事件驱动状态机

| 事件 | 处理 |
|---|---|
| `message_start` | 提取 message.id, model, role, usage |
| `content_block_start` | 按 index 初始化 content block（text / thinking / tool_use） |
| `content_block_delta` | 按 delta.type 累积：`text_delta` → text, `thinking_delta` → thinking, `signature_delta` → signature, `input_json_delta` → tool_use.input |
| `content_block_stop` | 记录 block 结束（前端标记，后端忽略） |
| `message_delta` | 提取 stop_reason, stop_sequence, usage |
| `message_stop` | 标记流结束（仅前端） |
| `ping` | 忽略（仅前端） |

#### Content Block 类型

- `text`：累积 `text` 字段
- `thinking`：累积 `thinking` + `signature` 字段
- `tool_use`：`input` 先以字符串累积 `partial_json`，**后处理尝试 `JSON.parse`**（与 OpenAI 不同，Anthropic 的 input 预期为 JSON 对象）
- 未知类型：保留全部原始字段，兼容未来扩展

#### 后处理

- 尝试将 `tool_use` block 的 `input` 从字符串 parse 为 JSON 对象
- parse 失败保留原始字符串并记录错误
- 过滤空占位 block

### 2.7 不完整流处理

- 前端：部分 chunk JSON parse 失败时记录错误，继续处理后续 chunk
- 结果设置 `_incomplete: true` 标记
- 前端 UI 显示"不完整"警告标签

### 2.8 数据流

```
ClickHouse response_body (原始 SSE 文本)
  → 后端 API 返回原始 body
  → 前端 reconstructStream() 实时还原
  → UI 展示
```

前后端各有一份重建逻辑：后端用于生成 timeline 事件，前端用于 Response Body 的 Raw/Reconstructed 视图切换。两者互不依赖。

## 3. 风险与约束

- **不完整流**：上游连接中断或超时导致 SSE 事件序列不完整，还原结果标记 `_incomplete: true` 并尽力展示已接收内容
- **工具调用参数跨分片**：Anthropic tool_use 的 `input_json_delta` 可能分多个事件发送，累积后 `JSON.parse` 可能失败，保留原始字符串
- **未知协议扩展**：未来新增协议（如 `/v1/responses`）需新增还原逻辑，当前按未知协议处理
- **thinking/signature 块**：这些特殊 content block 在 Anthropic 协议中出现，还原后保留原始内容但不做进一步语义解析
