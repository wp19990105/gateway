# 执行链路重建 — 技术方案
> 日期：2025-06-13
> 关联：[requirements/observability/execution-timeline.md](../../requirements/observability/execution-timeline.md)

## 1. 数据模型

### TimelineEvent

```ts
interface TimelineEvent {
  type: 'system' | 'user-input' | 'llm-response' | 'tool-call' | 'tool-result';
  label: string;
  content: string;
  toolName?: string;   // tool-call 时存在
  toolArgs?: string;   // tool-call 时存在
  turnIndex: number;   // 轮次编号，system prompt 为 0
}
```

后端 `backend/src/timeline.ts` 和前端 `frontend/src/types/index.ts` 共享同一结构。

## 2. 主流程

`computeTimeline(requestBody, responseBody, protocol, path)` — `timeline.ts:18`:

1. 根据 `protocol` 分派到 `parseOpenAI()` 或 `parseAnthropic()`
2. 解析请求体中的 messages，按 role 提取事件
3. 解析响应体（先 JSON.parse，失败则流式还原），提取 LLM 响应和 tool call
4. 返回 `TimelineEvent[]`

## 3. API 端点

```
GET /api/admin/logs/:requestId?timeline=true
```

在日志详情查询结果中附加 `timeline`（TimelineEvent[]）和 `timeline_dsl`（Mermaid DSL 字符串）。

## 4. OpenAI 协议事件提取

### 4.1 请求体（messages 数组）

| role | 生成事件 |
|---|---|
| `system` | type=system, turnIndex=0 |
| `user` | type=user-input, turnIndex++ |
| `assistant` | 有 content → type=llm-response；有 tool_calls → type=tool-call × N |
| `tool` | type=tool-result |

content 支持 string 或 multimodal array（提取 type=text 的块）。

### 4.2 响应体

- 先尝试 `JSON.parse`，成功则直接提取 `choices[].message`
- 失败则调用 `reconstructOpenAIStream()` 流式还原后再提取
- 从 `message.content` 生成 llm-response 事件，从 `message.tool_calls` 生成 tool-call 事件

## 5. Anthropic 协议事件提取

### 5.1 System Prompt

支持 string 和 content block array 两种形式，合并为单个 system 事件。

### 5.2 请求体（messages 数组）

| role | 生成事件 |
|---|---|
| `user` | turnIndex++，提取 text blocks → user-input；提取 tool_result blocks → tool-result |
| `assistant` | 遍历 content blocks：text → llm-response，tool_use → tool-call，thinking → llm-response(label="LLM 思考") |

### 5.3 响应体

- 先尝试 `JSON.parse`，成功则直接提取 `content` 数组
- 失败则调用 `reconstructAnthropicStream()` 流式还原后再提取
- 处理 text / tool_use / thinking 三种 block 类型

## 6. Mermaid 序列图 DSL 生成

`generateSequenceDSL(events)` — `timeline.ts:629`:

- 参与者：用户、AI应用、LLM、工具
- 按 turnIndex 分组事件
- 每轮添加 `Note over` 分隔线
- 文本经 `sanitizeDSL()` 处理：去除换行、引号、`{}`、`=`，转义 `#`/`<`/`>`，分号替换为全角
- 内容超长截断（用户输入 80 字符，其他 60 字符）

## 7. 前端展示

### 7.1 TimelineView (`TimelineView.tsx`)

- 垂直时间线，事件用彩色圆形+卡片展示
- 颜色映射：system=灰、user-input=蓝、llm-response=绿、tool-call=橙、tool-result=紫
- tool-call 的参数可展开/折叠
- 内容区最大高度 200px，溢出滚动

### 7.2 SequenceDiagramView (`SequenceDiagramView.tsx`)

- 使用 Mermaid.js 渲染 `sequenceDiagram` DSL
- 支持 Diagram / Code 双模式切换
- 渲染失败时显示错误提示

### 7.3 LogDetailDrawer 集成 (`LogDetailDrawer.tsx:196`)

- 执行链路区域使用 `Segmented` 切换时间线/序列图视图
- 数据来自 API 响应中的 `timeline` 和 `timeline_dsl` 字段

## 8. 数据流

```
ClickHouse request_body + response_body
  → GET /api/admin/logs/:id?timeline=true
  → computeTimeline() 解析并生成事件
  → generateSequenceDSL() 生成 DSL
  → 返回 JSON { timeline, timeline_dsl }
  → 前端 TimelineView / SequenceDiagramView 渲染
```
