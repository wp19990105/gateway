# 执行链路重建 — 详细需求
> 日期：2026-06-13
> 关联概要：[overview](overview.md)

## 1. 场景概述

运营人员在日志详情中查看一条 LLM 请求时，切换到"执行链路"区域，查看该次调用的完整执行过程，按事件顺序理解用户输入、LLM 响应和工具调用的时序关系。

## 2. 功能细节

### 2.1 事件类型

系统从请求体和响应体中提取以下事件类型：

| 事件类型 | 来源 | 展示内容 |
|---|---|---|
| System Prompt | 请求体中的 system 消息 | 系统提示词文本 |
| User Input | 请求体中的 user 消息 | 用户输入文本，标记所属对话轮次 |
| LLM Response | 响应体的文本内容 | LLM 文本响应或思考过程 (thinking) |
| Tool Call | 请求体/响应体中的工具调用 | 工具名称、参数 JSON |
| Tool Result | 请求体中的 tool 消息 | 工具返回结果 |

### 2.2 时间线视图 (Timeline)

- 垂直时间线布局：左侧时间轴 + 彩色事件标记 + 右侧内容卡片
- 事件按发生顺序排列，自动检测对话轮次（同一 user 消息开始新一轮）
- 轮次之间显示分隔线标记"── 新一轮对话 ──"
- 事件颜色编码：system(灰) / user-input(蓝) / llm-response(绿) / tool-call(橙) / tool-result(紫)
- Tool Call 事件的参数默认折叠，点击展开查看 JSON 详情

### 2.3 序列图视图 (Sequence Diagram)

- 使用 Mermaid sequence diagram 渲染
- 参与者：用户、AI应用、LLM、工具
- 展示各参与方之间的消息交互顺序
- 按轮次分组，带轮次分隔注释
- 支持两种展示模式切换：

| 模式 | 展示内容 |
|---|---|
| 图形 (Diagram) | Mermaid 渲染的 SVG 序列图 |
| 代码 (Code) | 原始 Mermaid DSL 文本 |

### 2.4 协议支持

| Provider | 请求体解析 | 响应体解析 |
|---|---|---|
| OpenAI Compatible | 遍历 messages 数组（system/user/assistant/tool） | 解析 choices 中的 content 和 tool_calls |
| Anthropic | 遍历 messages 数组（user/assistant content blocks） | 解析 content 数组中的 text/tool_use/thinking |

## 3. 状态与反馈

| 状态 | 行为 |
|---|---|
| 事件列表为空 | 时间线区域显示"无执行链路数据" |
| Mermaid 渲染失败 | 降级显示错误信息，引导用户切换到代码视图 |
| 解析异常 | 尽力提取可用事件，跳过无法识别的消息格式 |

## 4. 边界情况

- 非 LLM 请求（非 chat/completions 或 /messages 路径）：不生成事件，显示空状态
- 流式响应：后端先用内嵌的流式还原器还原响应体，再从中提取事件
- 多模态内容（图片等）：展示文本部分，图片以类型标记占位
- 超长内容（参数/工具结果）：在序列图 DSL 中截断，UI 卡片中完整展示
- 跨轮次多 tool_call：每个 tool_call 独立为一个事件，tool_result 绑定到对应轮次
