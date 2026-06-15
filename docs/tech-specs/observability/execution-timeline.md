# 执行链路重建 — 技术方案
> 日期：2026-06-15
> 关联：[requirements/observability/log-audit.md](../../requirements/observability/log-audit.md)

## 1. 问题描述

单次 LLM 调用可能涉及多轮对话、多次工具调用，请求体和响应体中包含丰富的交互信息。运营人员需要一个可视化的执行链路视图，按时间顺序展示 System Prompt、用户输入、LLM 响应、工具调用和工具结果，帮助理解 LLM 的完整推理过程。

## 2. 方案设计

### 2.1 数据模型

#### TimelineEvent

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

前后端共享同一 `TimelineEvent` 结构。

### 2.2 主流程

`computeTimeline(requestBody, responseBody, protocol, path)`：

1. 根据 `protocol` 分派到 `parseOpenAI()` 或 `parseAnthropic()`
2. 解析请求体中的 messages，按 role 提取事件
3. 解析响应体（先 JSON.parse，失败则流式还原），提取 LLM 响应和 tool call
4. 返回 `TimelineEvent[]`

### 2.3 API 端点

```
GET /api/admin/logs/:requestId?timeline=true
```

在日志详情查询结果中附加 `timeline`（TimelineEvent[]）和 `timeline_dsl`（Mermaid DSL 字符串）。

### 2.4 OpenAI 协议事件提取

#### 请求体（messages 数组）

| role | 生成事件 |
|---|---|
| `system` | type=system, turnIndex=0 |
| `user` | type=user-input, turnIndex++ |
| `assistant` | 有 content → type=llm-response；有 tool_calls → type=tool-call × N |
| `tool` | type=tool-result |

content 支持 string 或 multimodal array（提取 type=text 的块）。

#### 响应体

- 先尝试 `JSON.parse`，成功则直接提取 `choices[].message`
- 失败则调用 `reconstructOpenAIStream()` 流式还原后再提取
- 从 `message.content` 生成 llm-response 事件，从 `message.tool_calls` 生成 tool-call 事件

### 2.5 Anthropic 协议事件提取

#### System Prompt

支持 string 和 content block array 两种形式，合并为单个 system 事件。

#### 请求体（messages 数组）

| role | 生成事件 |
|---|---|
| `user` | turnIndex++，提取 text blocks → user-input；提取 tool_result blocks → tool-result |
| `assistant` | 遍历 content blocks：text → llm-response，tool_use → tool-call，thinking → llm-response(label="LLM 思考") |

#### 响应体

- 先尝试 `JSON.parse`，成功则直接提取 `content` 数组
- 失败则调用 `reconstructAnthropicStream()` 流式还原后再提取
- 处理 text / tool_use / thinking 三种 block 类型

### 2.6 Mermaid 序列图 DSL 生成

`generateSequenceDSL(events)`：

- 参与者：用户、AI应用、LLM、工具
- 按 turnIndex 分组事件
- 每轮添加 `Note over` 分隔线
- 文本经 `sanitizeDSL()` 处理：去除换行、引号、`{}`、`=`，转义 `#`/`<`/`>`，分号替换为全角
- 内容超长截断（用户输入 80 字符，其他 60 字符）

### 2.7 前端展示

#### 时间线视图

- 垂直时间线，事件用彩色圆形+卡片展示
- 颜色映射：system=灰、user-input=蓝、llm-response=绿、tool-call=橙、tool-result=紫
- tool-call 的参数可展开/折叠
- 内容区最大高度 200px，溢出滚动

#### 序列图视图

- 使用 Mermaid.js 渲染 `sequenceDiagram` DSL
- 支持 Diagram / Code 双模式切换
- 渲染失败时显示错误提示

#### 日志详情集成

- 执行链路区域使用 `Segmented` 切换时间线/序列图视图
- 数据来自 API 响应中的 `timeline` 和 `timeline_dsl` 字段

### 2.8 数据流

```
ClickHouse request_body + response_body
  → GET /api/admin/logs/:id?timeline=true
  → computeTimeline() 解析并生成事件
  → generateSequenceDSL() 生成 DSL
  → 返回 JSON { timeline, timeline_dsl }
  → 前端时间线视图 / 序列图视图渲染
```

## 3. 风险与约束

- **非 LLM 请求无数据**：非 chat/completions 或 /messages 路径的请求不生成 timeline，展示"无执行链路数据"空状态
- **Mermaid 渲染失败**：复杂序列或特殊字符可能导致 Mermaid 渲染异常，降级显示错误提示并引导切换到代码视图
- **超长内容截断**：DSL 生成时用户输入截断 80 字符、其他内容截断 60 字符，截断点可能丢失语义；UI 卡片中完整展示不受影响
- **多模态内容**：图片等非文本内容以类型标记占位，不展示实际二进制数据
- **流式响应依赖还原**：流式响应的 timeline 提取依赖内嵌流式还原器，还原失败则丢失当前轮次的 LLM 响应和 tool call 事件
