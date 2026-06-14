# 日志审计 — 详细需求
> 日期：2026-06-14（更新）
> 关联概要：[overview](overview.md)

## 1. 场景概述

运营人员打开"日志审计"页面，按条件筛选请求日志列表，点击某条日志进入详情，查看完整的 HTTP 请求/响应报文。在详情中可切换流式响应的 Raw/Reconstructed 视图，以及查看该次调用的执行链路时间线和序列图。

## 2. 日志列表

以表格形式展示请求日志：


| 列名 | 示例 | 说明 |
|---|---|---|
| 请求时间 | 2026-06-14 10:30:00 | 请求发生的时间 |
| HTTP 方法 | POST | 请求的 HTTP 方法（GET / POST 等） |
| 路径 | `/v1/chat/completions` | 请求 URL 路径 |
| 协议 | `OpenAI 兼容(chat/completions）` | 标签形式展示：`OpenAI 兼容（chat/completions）` 或 `Anthropic` |
| 模型 | deepseek | 使用的 LLM 模型名称 |
| 网关实例 | my-instance | 处理请求的网关实例名称 |
| 状态码 | 200 | HTTP 响应状态码（200 / 400 / 502 / 504 等），以彩色标签展示，200 绿色，其它400 红色 |
| 耗时(ms) | 234 | 请求处理耗时，单位毫秒 |
| 客户端 IP | 192.168.1.100 | 发起请求的客户端 IP 地址 |
| 错误信息 | — | 请求失败时的错误描述，成功时为空 |
| 操作 | 详情 | 「详情」按钮 |


- **排序：** 默认按请求时间倒序排列

**筛选条件：**

| 筛选项 | 控件 | 说明 |
|---|---|---|
| 时间范围 | RangePicker（日期+时分秒） | 按请求时间过滤 |
| 状态码 | Select | 从日志中聚合选项，如：200 / 400 / 502 / 504 |
| 网关实例 | Select | 从已配置的实例列表中选择 |
| 路径搜索 | Input.Search | 路径字段的模糊搜索 |

- 筛选条件确定后，点击"刷新"按钮手动触发查询
- 分页：服务端分页，显示总数、当前页码、每页条数

## 3. 日志详情

点击列表中的"详情"按钮，在右侧抽屉中展示该请求的完整日志。

### 3.1 基本信息

详情顶部展示该条请求的关键元数据，便于运营人员快速确认请求上下文：

| 字段 | 示例 | 说明 |
|---|---|---|
| 请求时间 | 2026-06-14 10:30:00 | 请求发生的时间 |
| 方法 | POST | 以彩色标签展示 |
| 路径 | `/v1/chat/completions` | 请求 URL 路径 |
| 状态码 | 200 | 以彩色标签展示，200 绿色，其它400 红色 |
| 耗时 | 234 ms | 请求处理耗时，单位毫秒 |
| 实例 | my-instance | 处理请求的网关实例名称 |
| 客户端 IP | 192.168.1.100 | 发起请求的客户端 IP 地址 |
| 错误信息 | — | 仅请求失败时展示，红色文字，占满整行 |

### 3.2 双视角切换

| 视角 | 展示内容 |
|---|---|
| 调用方 → 网关 | 客户端发送到网关的请求行、请求头、请求体；网关返回给客户端的响应行、响应头、响应体 |
| 网关 → 上游 | 网关转发到上游 LLM 的请求行（含 baseUrl 拼接后的完整路径）、请求头、请求体；上游返回的响应行、响应头、响应体 |

- 视角通过控件切换
- 每个视角下展示两段 HTTP 报文：请求报文和响应报文
- 报文格式：起始行 + 关键头部 + 空行 + Body

### 3.3 流式响应还原

运营人员在日志详情中查看一条流式响应的请求时，Response Body 区域展示原始 SSE 文本。切换到 Reconstructed 视图后，系统将 SSE 事件动态还原为对应协议的非流式响应格式。

#### 3.3.1 视图切换

仅在 Response Body 区域提供 Raw Stream / Reconstructed 切换。Request Line、Request Headers、Request Body、Status Line、Response Headers 始终保持原始展示，不受此切换影响。

| 视图 | 展示内容 |
|---|---|
| Raw Stream | 原始 SSE 文本 |
| Reconstructed | 还原后的非流式 JSON |

#### 3.3.2 流式响应识别

系统通过以下规则判断一个响应是否为流式响应：

1. 优先检查响应头 `Content-Type` 是否包含 `text/event-stream`
2. 兜底检查响应体是否包含 `data:` 行

#### 3.3.3 协议支持

##### OpenAI 兼容（chat/completions）

还原目标为 `chat.completion` 对象，各字段取值方式：

| 字段 | 取值方式 |
|---|---|
| `id` | 取第一个非空 chunk 的 `id` |
| `object` | 固定值 `"chat.completion"` |
| `created` | 取第一个非空 chunk 的 `created` |
| `model` | 取第一个非空 chunk 的 `model` |
| `system_fingerprint` | 取第一个非空 chunk 的 `system_fingerprint`，若流中未出现则不输出 |
| `choices[].index` | 取自 chunk 中 `choice.index` |
| `choices[].message.role` | 取自 `delta.role`（通常仅首个 chunk 出现） |
| `choices[].message.content` | 将所有 chunk 的 `delta.content` 按顺序拼接，`null` 跳过 |
| `choices[].message.tool_calls` | 按 `index` 两级聚合：先按 choice index 分组，每组内按 tool_call index 合并，`function.name` 和 `function.arguments` 均为字符串拼接，最终 `arguments` 保持字符串不做 JSON.parse |
| `choices[].finish_reason` | 取最后一个有值的 `finish_reason` |
| `usage` | 取自含 `usage` 字段的 chunk（通常为最后一个），若流中未出现则不输出 |
| `_incomplete` | `id` 为空或存在 JSON 解析异常时设为 `true` |

##### Anthropic

还原目标为 Message Response 对象，各字段取值方式：

| 字段 | 取值方式 |
|---|---|
| `id` | 取自 `message_start` 事件中的 `message.id` |
| `type` | 固定值 `"message"` |
| `role` | 取自 `message_start` 事件中的 `message.role`，默认 `"assistant"` |
| `model` | 取自 `message_start` 事件中的 `message.model` |
| `content` | 由 `content_block_start` + `content_block_delta` 事件逐块累积构建，按 `index` 排序 |
| `content[].type` | 保留事件中的原始 block 类型（`text` / `thinking` / `tool_use` 等） |
| `content[].text` | 由 `text_delta` 累积拼接 |
| `content[].thinking` | 由 `thinking_delta` 累积拼接 |
| `content[].signature` | 由 `signature_delta` 累积拼接 |
| `content[].input`（tool_use） | 由 `input_json_delta` 的 `partial_json` 累积拼接为字符串，最终尝试 `JSON.parse` 为对象；解析失败保留原始字符串 |
| `stop_reason` | 取自 `message_delta` 事件中的 `delta.stop_reason` |
| `stop_sequence` | 取自 `message_delta` 事件中的 `delta.stop_sequence`，若未出现则不输出 |
| `usage` | 取自 `message_start` 或 `message_delta` 中的 `usage`，后者覆盖前者 |
| `_incomplete` | 未收到 `message_stop`、存在 JSON 解析异常、`id` 为空、或 tool_use input 解析失败时设为 `true` |


#### 3.3.4 复制行为

| 当前视图 | 复制内容 |
|---|---|
| Raw Stream | 原始 SSE 文本 |
| Reconstructed | 还原后的 JSON |

#### 3.3.5 流式还原状态

| 状态 | 行为 |
|---|---|
| 还原成功 | 展示格式化 JSON |
| 还原部分成功 | 展示部分还原结果，同时显示黄色警告标记"响应可能不完整" |
| 无法还原 | 降级为仅展示 Raw 视图，Reconstructed 选项不可用 |
| 非流式响应 | 不显示 Raw/Reconstructed 切换，直接展示 JSON |

#### 3.3.6 流式还原边界情况

- SSE 事件序列不完整（缺少 message_start 等关键事件）：尽力还原，标记 `_incomplete: true`
- 工具调用参数跨多个 delta 分片：累积拼接后解析
- thinking / signature 等特殊 content block：原样保留在还原结果中
- 暂不处理的拓展协议（如 `/v1/responses`）：按未知协议返回错误

### 3.4 执行链路重建

运营人员在日志详情中切换到"执行链路"区域，查看该次调用的完整执行过程，按事件顺序理解用户输入、LLM 响应和工具调用的时序关系。

#### 3.4.1 事件类型

系统从请求体和响应体中提取以下事件类型：

| 事件类型 | 来源 | 展示内容 |
|---|---|---|
| System Prompt | 请求体中的 system 消息 | 系统提示词文本 |
| User Input | 请求体中的 user 消息 | 用户输入文本，标记所属对话轮次 |
| LLM Response | 响应体的文本内容 | LLM 文本响应或思考过程 (thinking) |
| Tool Call | 请求体/响应体中的工具调用 | 工具名称、参数 JSON |
| Tool Result | 请求体中的 tool 消息 | 工具返回结果 |

#### 3.4.2 时间线视图 (Timeline)

- 垂直时间线布局：左侧时间轴 + 彩色事件标记 + 右侧内容卡片
- 事件按发生顺序排列，自动检测对话轮次（同一 user 消息开始新一轮）
- 轮次之间显示分隔线标记"── 新一轮对话 ──"
- 事件颜色编码：system(灰) / user-input(蓝) / llm-response(绿) / tool-call(橙) / tool-result(紫)
- Tool Call 事件的参数默认折叠，点击展开查看 JSON 详情

#### 3.4.3 序列图视图 (Sequence Diagram)

- 使用 Mermaid sequence diagram 渲染
- 参与者：用户、AI应用、LLM、工具
- 展示各参与方之间的消息交互顺序
- 按轮次分组，带轮次分隔注释
- 支持两种展示模式切换：

| 模式 | 展示内容 |
|---|---|
| 图形 (Diagram) | Mermaid 渲染的 SVG 序列图 |
| 代码 (Code) | 原始 Mermaid DSL 文本 |

#### 3.4.4 协议支持

| Provider | 请求体解析 | 响应体解析 |
|---|---|---|
| OpenAI chat/completions | 遍历 messages 数组（system/user/assistant/tool） | 解析 choices 中的 content 和 tool_calls |
| Anthropic | 遍历 messages 数组（user/assistant content blocks） | 解析 content 数组中的 text/tool_use/thinking |

#### 3.4.5 执行链路状态

| 状态 | 行为 |
|---|---|
| 事件列表为空 | 时间线区域显示"无执行链路数据" |
| Mermaid 渲染失败 | 降级显示错误信息，引导用户切换到代码视图 |
| 解析异常 | 尽力提取可用事件，跳过无法识别的消息格式 |

#### 3.4.6 执行链路边界情况

- 非 LLM 请求（非 chat/completions 或 /messages 路径）：不生成事件，显示空状态
- 流式响应：后端先用内嵌的流式还原器还原响应体，再从中提取事件
- 多模态内容（图片等）：展示文本部分，图片以类型标记占位
- 超长内容（参数/工具结果）：在序列图 DSL 中截断，UI 卡片中完整展示
- 跨轮次多 tool_call：每个 tool_call 独立为一个事件，tool_result 绑定到对应轮次

### 3.5 复制功能

每个报文区域提供复制按钮，复制当前报文文本。流式响应区域根据当前视图（Raw/Reconstructed）复制对应内容。

## 4. 状态与反馈

| 状态 | 行为 |
|---|---|
| 列表加载中 | 表格显示 spinning 加载指示器 |
| 列表为空 | 显示 Empty 占位提示"暂无日志记录" |
| 查询失败 | 显示 error 提示，提供重试按钮 |
| 详情加载中 | 抽屉内显示 loading 状态 |
| 详情加载失败 | 抽屉内显示错误信息 |

## 5. 边界情况

- 请求体或响应体为空时，Body 区域显示占位文本"（空）"
- 大报文（超过 100KB）不做截断，依赖前端虚拟滚动（浏览器原生滚动）
- 日志列表排除大字段（request_body, response_body, headers）以保障查询性能，仅在查询详情时返回完整数据

## 6. 验收标准

- 日志列表按时间请求倒序展示，支持服务端分页
- 按时间范围、状态码、网关实例、路径模糊搜索筛选
- 列表加载中展示 spinning 指示器，空数据展示占位提示
- 详情顶部展示基本信息（请求时间、方法、路径、状态码、耗时、实例、客户端IP），失败时显示错误信息
- 点击详情按钮，右侧抽屉展示完整日志，支持「调用方→网关」和「网关→上游」双视角切换
- 请求报文和响应报文按起始行+头部+空行+Body 格式展示
- 流式响应（Content-Type 为 text/event-stream 或响应体含 data: 行）展示 Raw/Reconstructed 切换
- Raw Stream 视图展示原始 SSE 文本
- OpenAI 兼容协议：Reconstructed 视图正确还原为 chat.completion 非流式格式 JSON
- Anthropic 协议：Reconstructed 视图正确还原为 Message Response 非流式格式 JSON
- 非流式响应不显示 Raw/Reconstructed 切换，直接展示 JSON
- 还原部分成功时展示部分结果和警告标记
- 无法还原时降级为仅 Raw 视图，Reconstructed 选项不可用
- 时间线视图按事件顺序展示，事件按类型着色区分（system/user-input/llm-response/tool-call/tool-result）
- 自动检测对话轮次，轮次间显示分隔标记
- Tool Call 事件参数默认折叠，点击可展开查看 JSON
- 序列图视图使用 Mermaid 渲染，展示用户、AI 应用、LLM、工具之间的交互
- 支持图形模式和代码模式切换，代码模式展示原始 Mermaid DSL
- 非 LLM 请求（非 chat/completions 或 /messages 路径）显示空状态
- Mermaid 渲染失败时降级显示错误信息，引导切换到代码视图
- 事件列表为空时显示"无执行链路数据"
- 报文区域提供复制按钮，可复制当前报文文本
- 详情加载中/加载失败有对应状态展示
- 请求体或响应体为空时，Body 区域显示"（空）"占位
