# AI 应用执行链路重建（Execution Timeline）方案

## 一、背景

系统已经具备 AI 网关能力，可记录 AI 应用与 LLM 之间的完整请求响应日志，包括：

- 请求时间、请求行、请求头、请求体
- 响应行、响应头、响应体、上游应用信息、模型信息
- 流式响应还原后的完整结果

随着多种 AI 应用接入（如 Claude Code、Codex、Cursor、Dify、自研 Agent 等），单纯查看请求响应日志已难以理解应用执行行为。

因此需要构建“执行链路重建（Execution Timeline）”，基于 Session 聚合和协议解析，重建 AI 应用与 LLM、工具之间的交互过程，并以可视化方式展示。

------

## 二、目标

构建一套基于网关日志的执行链路重建能力。

用户能够：

- 查看某个 Session 的完整执行过程
- 查看某轮用户交互对应的执行过程（可选 Interaction Group）
- 查看 LLM 调用链路
- 查看 Tool 调用过程
- 查看最终结果生成过程
- 快速定位对应的原始请求响应日志
- 支持不同应用的上下文压缩逻辑预留能力

最终以时序图或其他可视化形式展示执行链路。

------

## 三、产品定位

**Execution Timeline（执行链路重建）**定位为：

- 基于网关日志重建执行链路
- 不依赖 Agent 内部 Planner/Memory/Task Queue
- 不等同 OpenTelemetry 级别的真实运行观测

**原则**：链路重建基于日志推断，不要求应用额外埋点。

因此本功能的目标是：基于日志推断和重建执行过程；而不是：基于 Agent 内部埋点进行观测。这是两个不同方向。

------

## 四、总体设计原则

1. **日志为唯一事实来源**：请求、响应、Tool 调用和结果是核心数据，所有展示结果都来自日志解析。
2. **Session 为组织单位**：用户通过 Session 查看多轮对话、多次 LLM 调用、Tool 调用过程、最终结果
3. **统一协议模型**：OpenAI、Anthropic 等协议转换为统一中间模型，后续逻辑统一处理。未来新增协议时：不修改前端、不修改链路重建逻辑，仅新增协议解析器。
4. **Execution Timeline 为核心资产**：可视化（如时序图）只是展示方式。
5. **可扩展性**：未来可支持 Trace Tree、DAG、Flame Graph 等展示形式。

------

## 五、Session 聚合

- 支持从请求中提取 Session ID（可配置 Header 或 Body）。
- 没有 Session ID 的请求不参与链路重建。
- Session 页面可展示：
  - Session 列表
  - 时间范围、请求数量、活跃状态

------

## 六、执行链路模型

- 核心数据结构：**Execution Timeline**
  - 节点类型：
    - User Message / Input
    - AI 应用请求
    - LLM 调用
    - Tool 调用及结果
    - MCP 调用（预留）
    - 未来其它类型节点
  - 关系：
    - 串行、并行、层级结构
- 未来可扩展：
  - Multi-Agent
  - Remote Tool
  - Agent Delegation

------

## 七、Interaction Group / Round 识别

- 将“轮次（Round）”概念改为  Interaction Group，用于表示用户任务的逻辑单位。
- Interaction Group 可基于：
  - 用户输入事件
  - LLM 调用序列
  - Tool 执行序列
- 关键原则：
  - 不依赖消息文本完整性（避免上下文压缩导致断裂）
  - 保证 Execution Timeline 本身永远准确
- 用户可选择 Interaction Group 展示（可选，不作为核心数据模型）

------

## 八、Tool Call 重建

- 支持：
  - 单工具调用
  - 多工具调用
  - 并行工具调用
- Tool 调用与结果关联通过日志唯一标识或 requestId 建立
- 保证 Tool 调用链完整，即使上下文压缩发生

------

## 九、协议兼容性

- MVP 支持：
  - OpenAI Chat Completions
  - Anthropic Messages API + Tool Use / Tool Result
- 协议解析器插件化：
  - 新协议仅需新增解析器
  - 不影响前端展示和核心链路逻辑

------

## 十、Application Profile

- 目标：支持不同 AI 应用采用不同上下文压缩和 Interaction Group 识别逻辑
- 功能：
  - 对应应用名称选择解析策略
  - 预留用户自定义 Profile
- MVP 内置 Profile：
  - **Claude Code**
    - 内置 Interaction Group、上下文压缩、Tool 调用识别逻辑
- 未来：
  - 支持 Codex、Cursor、Dify、自研 Agent
  - 用户可创建自定义 Profile
- Profile 将影响：
  - Interaction Group 切分策略
  - 上下文压缩识别
  - Tool Call 重建策略

------

## 十一、前端展示

1. **Session 维度**：列表、时间范围、请求数量
2. **Interaction Group 维度**（可选）
   - 用户输入
   - Task 开始/结束时间
   - 调用次数
3. **Timeline 维度**
   - 用户、AI 应用、LLM、工具交互
   - 基于 Execution Timeline 渲染时序图
4. **原始日志查看**
   - 跳转到 request / response / headers / metadata

------

## 十二、性能与分层原则

- 一次 Task/Session 可能包含大量请求和 Tool 调用
- 支持分层展示、按需加载
- Timeline 保持 Execution Sequence 准确性，不受上下文压缩影响

------

## 十三、未来扩展方向

- Prompt 分析：Prompt 结构、System Prompt、Prompt 长度、Prompt冲突
- Tool 使用分析：工具使用频率、工具耗时、工具成功率
- 成本分析：Session 成本、Agent 成本、Tool 成本
- 安全分析：Prompt Injection、敏感信息泄露、越权调用
- Agent 行为评测：Agent 行为、Tool 使用路径、任务完成情况

------

## 十四、实施要求

- 优先理解现有日志和代码结构
- 不预设数据库表结构和接口实现
- 不预设前端技术实现
- 关键设计决策逐步确认
- 核心原则：
  - Session 为基础
  - Execution Timeline 为核心
  - Interaction Group / Round 为推断视图，可选
  - Application Profile 预留上下文压缩策略
- 实现细节根据现有代码库逐步实现并与用户确认，而不是直接按照本文档假设实现。

