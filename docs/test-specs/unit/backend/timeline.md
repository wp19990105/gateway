# Timeline 解析与 DSL 生成 — 后端单元测试用例

> 日期：2025-06-19
> 关联技术方案：[log-audit](../../../tech-specs/observability/log-audit.md)
> 测试工具：vitest

## 1. 被测函数

| 函数 | 所在文件 | 说明 |
|---|---|---|
| `computeTimeline` | `src/timeline.ts` | 主入口，解析请求/响应 JSON 生成 TimelineEvent 数组 |
| `generateSequenceDSL` | `src/timeline.ts` | 将 TimelineEvent 数组转为 Mermaid 序列图 DSL |

## 2. 测试用例

### 2.1 computeTimeline — OpenAI 协议

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-TIMELINE-openai-simple | 解析简单的用户-助手对话 | user + assistant 消息 | 包含 user-input 和 llm-response 事件 |
| UT-BE-TIMELINE-openai-system | 解析 system prompt | system + user 消息 | 包含 type=system 事件 |
| UT-BE-TIMELINE-openai-tool-call | 解析工具调用和结果 | user + tool_calls + tool 消息 | 包含 tool-call 和 tool-result 事件 |
| UT-BE-TIMELINE-openai-json-response | 解析非流式 JSON 响应中的 tool_calls | choices[].message.tool_calls | 正确提取 toolName 和 toolArgs |
| UT-BE-TIMELINE-openai-content-array | 处理 content 为数组（text + image_url） | 混合 content block | text 正常拼接，image_url 显示 [图片] |

### 2.2 computeTimeline — Anthropic 协议

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-TIMELINE-anthropic-simple | 解析简单对话 | user + assistant (content blocks) | 正确提取 user-input 和 llm-response |
| UT-BE-TIMELINE-anthropic-system | 解析 system prompt（字符串） | system: string | 包含 type=system 事件 |
| UT-BE-TIMELINE-anthropic-system-array | 解析 system prompt（数组） | system: [{type:text}] | 多段文本拼接为 system 事件 |
| UT-BE-TIMELINE-anthropic-tool-use | 解析工具使用和结果 | tool_use + tool_result blocks | 包含 tool-call 和 tool-result 事件 |
| UT-BE-TIMELINE-anthropic-thinking | 解析 thinking 块 | content 含 thinking 类型 | 生成思考标签事件 |

### 2.3 computeTimeline — 边界情况

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-TIMELINE-empty-body | 空的请求体和响应体 | "" | 返回空数组 |
| UT-BE-TIMELINE-invalid-json | 非 JSON 输入 | "not json" | 返回空数组（安全降级） |
| UT-BE-TIMELINE-unknown-protocol | 不支持的协议 | protocol="unknown" | 返回空数组 |
| UT-BE-TIMELINE-no-messages | 无 messages 数组 | {} | 返回空数组 |

### 2.4 generateSequenceDSL

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-TIMELINE-dsl-basic | 生成基本序列图 | user + llm 事件 | 含 sequenceDiagram、用户、LLM 节点 |
| UT-BE-TIMELINE-dsl-empty | 空事件列表 | [] | 返回空字符串 |
| UT-BE-TIMELINE-dsl-tool-call | 包含工具调用的序列图 | tool-call + tool-result 事件 | 含工具节点和 get_weather 调用 |

## 3. 验收标准

- [ ] 所有 UT-BE-TIMELINE 用例通过
- [ ] OpenAI 和 Anthropic 协议均覆盖正常路径和边界
- [ ] 异常输入安全降级，不抛异常
