# AI 应用执行链路重建（Execution Timeline）方案 — 单条请求响应版本

## 一、背景

系统已经具备 AI 网关能力，可记录 AI 应用与 LLM 之间的完整请求响应日志，包括：

* 请求时间、请求行、请求头、请求体
* 响应行、响应头、响应体、上游应用信息、模型信息
* 流式响应还原后的完整结果
* 已通过请求头解析该次请求所属的 session，并可按 session 重组日志

为了快速理解单次用户请求的执行过程，需要基于单条请求响应日志绘制 **Execution Timeline**，直观呈现用户请求、LLM 调用、工具调用和最终结果。

---

## 二、目标

构建一套基于单条日志的执行链路可视化能力，用户能够：

* 查看单条请求的完整执行过程
* 直观理解 LLM 调用和工具调用的顺序与关系
* 快速定位对应的原始请求响应日志

最终以 **时序图**或其他可视化形式展示。

---

## 三、产品定位

**Execution Timeline（执行链路重建）** 定位为：


* 基于网关日志重建单条请求执行链路
* 不依赖 Agent 内部 Planner/Memory/Task Queue
* 不等同 OpenTelemetry 级别的真实运行观测

**原则**：链路重建基于日志还原，不要求应用额外埋点。

---

## 四、总体设计原则

1. **日志为唯一事实来源**：请求、响应、Tool 调用和结果是核心数据，所有展示结果都来自日志解析。
2. **Session 为组织单位**：单条请求响应仍可关联 Session 信息，但 Timeline 仅针对该请求。
3. **统一协议模型**：OpenAI、Anthropic 等协议转换为统一中间模型，渲染逻辑一致。
4. **Execution Timeline 为核心资产**：可视化只是展示方式，Timeline 数据本身可复用。
5. **可扩展性**：未来可支持 Trace Tree、DAG、Flame Graph 等展示形式。

---

## 五、执行链路模型（单条日志版）

* 核心数据结构：**Execution Timeline**

  * **事件类型（Event）**

    * User Message / Input
    * AI 应用请求（LLM Call）
    * LLM 响应
    * Tool 调用及结果
    * MCP 调用（预留）
  * **关系**

    * 串行或层级结构
* Timeline 构建流程：

  1. 从请求日志解析 **事件节点**（User Input、LLM Request/Response、Tool Call/Result）
  2. 按时间或调用关系排序生成 Timeline
  3. 渲染时序图

---

## 六、Timeline 重建简化规则

针对单条请求响应：

* Timeline 直接展示请求相关的事件节点
* 并行 Tool 调用可按照 `tool_call_id` 或日志顺序关联结果
* Timeline 节点直接映射日志条目

---

## 七、前端展示

1. **单条请求维度**

   * 用户、AI 应用、LLM、Tool
   * 基于 Execution Timeline 渲染时序图
2. **分层展示**

   * 单条请求事件较多时，可折叠 Tool 调用或 LLM 内部细节

---

## 八、性能与分层原则

* 支持一次请求包含大量工具调用
* 分层加载、按需渲染
* Timeline 数据可缓存，用于快速切换视图

---

## 九、实施要求

* 优先理解现有日志结构
* Timeline 构建逻辑仅基于单条请求响应日志
* 不预设数据库表结构或前端技术
* 核心原则：

  * 单条请求为展示单位
  * Execution Timeline 为核心资产
* 实现细节可逐步确认并与用户校验