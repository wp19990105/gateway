# 流式响应还原 — 详细需求
> 日期：2026-06-13
> 关联概要：[overview](overview.md)

## 1. 场景概述

运营人员在日志详情中查看一条流式响应的请求时，Response Body 区域展示原始 SSE 文本。切换到 Reconstructed 视图后，系统将 SSE 事件动态还原为对应协议的结构化 JSON 响应。

## 2. 功能细节

### 2.1 视图切换

仅在 Response Body 区域提供 Raw Stream / Reconstructed 切换。Request Line、Request Headers、Request Body、Status Line、Response Headers 始终保持原始展示，不受此切换影响。

| 视图 | 展示内容 |
|---|---|
| Raw Stream | 原始 SSE 文本 |
| Reconstructed | 还原后的非流式 JSON |

### 2.2 协议支持

| Provider | 还原目标格式 | 关键还原逻辑 |
|---|---|---|
| OpenAI Compatible | `chat.completion` | 合并 `delta.content`，按 `index` 聚合 tool_calls，合并 usage |
| Anthropic | Message Response | 事件状态机合并 text / thinking / tool_use 增量，解析 tool_use.input |

### 2.3 流式响应识别

系统通过以下规则判断一个响应是否为流式响应：

1. 优先检查响应头 `Content-Type` 是否包含 `text/event-stream`
2. 兜底检查响应体是否包含 `data:` 行

### 2.4 复制行为

| 当前视图 | 复制内容 |
|---|---|
| Raw Stream | 原始 SSE 文本 |
| Reconstructed | 还原后的 JSON |

## 3. 状态与反馈

| 状态 | 行为 |
|---|---|
| 还原成功 | 展示格式化 JSON |
| 还原部分成功 | 展示部分还原结果，同时显示黄色警告标记"响应可能不完整" |
| 无法还原 | 降级为仅展示 Raw 视图，Reconstructed 选项不可用 |
| 非流式响应 | 不显示 Raw/Reconstructed 切换，直接展示 JSON |

## 4. 边界情况

- SSE 事件序列不完整（缺少 message_start 等关键事件）：尽力还原，标记 `_incomplete: true`
- 工具调用参数跨多个 delta 分片：累积拼接后解析
- thinking / signature 等特殊 content block：原样保留在还原结果中
- 暂不处理的拓展协议（如 `/v1/responses`）：按未知协议返回错误
