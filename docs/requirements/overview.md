# 产品需求总览

本文档从**产品视角**描述 LLM 网关做什么，适用于所有需要理解系统功能的读者。


---

## 一. 产品概述

### 1. 需求背景

#### 1.1 行业趋势

企业级 AI 应用正从"单一供应商对接"转向"多供应商策略"：

- **成本优化**：不同模型（GPT-4o、Claude Sonnet 等）定价差异大，需灵活选择路由目标
- **供应商冗余**：避免单一 LLM 提供商故障导致业务中断
- **合规与数据驻留**：部分场景要求数据必须通过特定区域或供应商处理
- **安全管控**：API Key 作为敏感资产，需要集中管理而非散落在各应用配置中

#### 1.2 核心痛点

| 痛点 | 具体表现 | 影响 |
|---|---|---|
| API Key 散落 | 每个 AI 应用配置文件硬编码 Key，缺乏统一管理 | 泄露风险高，更换 Key 需逐个修改，难以轮转 |
| 多供应商适配 | 各厂商协议差异大，应用需维护多套 SDK 或自行适配 | 开发成本高，切换供应商周期长 |
| 缺乏审计追溯 | 无统一日志，LLM 调用不可追溯 | 产线问题排查困难，无法满足合规审计要求 |
| 无统一监控 | 无法集中观察用量、错误率和响应延迟 | 成本不可控，问题被动响应 |


---

### 2. 产品定位

LLM 网关是一个轻量级反向代理，部署在 AI 应用和上游 LLM 提供商之间，统一处理认证、路由和日志审计。

解决的核心问题：

- AI 应用对接多个 LLM 提供商（OpenAI 兼容、Anthropic 兼容），各自认证方式不同
- API Key 分散在各应用中，缺乏统一的安全管控和审计
- 缺少请求级别的全量日志，排查问题困难

---

### 3. 用户角色与场景

#### 3.1 角色定义

| 角色 | 职责 | 关心什么 |
|---|---|---|
| **平台管理员** | 配置上游提供商、创建和维护网关实例、监控整体使用情况 | 配置的简便性、安全管控、全局可视性 |
| **AI 应用开发者** | 将应用接入网关、调试代理请求、排查接口异常 | 接口兼容性（不改代码就能接入）、排查工具有效性 |
| **安全审计员** | 审查 LLM 请求日志、检查数据合规、追溯异常调用 | 日志完整性、检索效率、审计追溯能力 |

#### 3.2 典型场景

##### 场景 A：多供应商统一接入

某团队同时使用 OpenAI（GPT-4o）和 Anthropic（Claude Sonnet），不同项目使用不同 API Key。

```
管理员在网关中配置两个上游
  → 为每个上游创建对应的网关实例（fixed 模式）
  → 各项目按需使用 /gateway/{pathPrefix}/... 进行调用
  → 网关自动完成认证替换，开发者只需关注业务逻辑
```

##### 场景 B：安全审计追溯

安全部门发现某次 LLM 输出了敏感信息，需要追溯到具体的请求发起方和上下文。

```
审计员进入日志审计页面
  → 按时间范围筛选可疑时段
  → 通过 session_id 聚合查看完整对话上下文
  → 比对调用方视角 vs 上游视角的报文，确认 Key 使用情况
```

##### 场景 C：故障排查

AI 应用间歇性报错"上游超时"，需要判断是 LLM 提供商问题还是网关问题。

```
开发者查看请求日志
  → 筛选 4xx/5xx 响应
  → 对比网关耗时与上游耗时
  → 如果是上游超时（网关耗时 ≈ 上游耗时），联系提供商；
     如果是网关内部错误（网关耗时 >> 上游耗时），排查网关配置
```

---

### 4. 功能业务流程

以下从多角色视角展示 LLM 网关的完整业务流程：

```mermaid
sequenceDiagram
    participant Admin as 平台管理员
    participant App as AI 应用
    participant GW as LLM 网关
    participant CH as ClickHouse

    rect rgb(230, 245, 255)
        note right of Admin: 配置阶段
        Admin->>GW: 添加上游（名称/协议/地址/Key）
        Admin->>GW: 基于上游创建实例（选择认证模式）
        GW-->>Admin: 返回实例的路由前缀（pathPrefix）
    end

    rect rgb(255, 245, 230)
        note right of App: 运行时阶段
        App->>GW: POST /gateway/{pathPrefix}/v1/chat/completions
        GW->>GW: 匹配实例 → 替换认证头 → 记录请求报文
        alt 流式请求（SSE）
            GW->>Upstream: 转发请求（流式）
            Upstream-->>GW: SSE 流式响应
            GW-->>App: 实时穿透流式响应
            GW->>GW: 异步拼接完整响应文本
        else 非流式请求
            GW->>Upstream: 转发请求
            Upstream-->>GW: 完整响应
            GW-->>App: 透传响应
        end
        GW->>CH: 异步写入请求日志（四段报文 + 元数据）
    end
```

---

### 5. 功能结构图

```mermaid
graph LR
    GW["LLM 网关"]

    GW --> Admin["管理后台（Admin Panel）"]
    GW --> Proxy["代理运行时（Proxy Runtime）"]

    Admin --> Upstream["上游管理（Upstreams）"]
    Upstream --> U1["列表查看<br/>名称/协议/地址/创建时间/操作"]
    Upstream --> U2["创建上游<br/>名称 + 协议 + Base URL + API Key"]
    Upstream --> U3["编辑上游<br/>修改任意属性"]
    Upstream --> U4["删除上游<br/>校验是否被实例引用"]

    Admin --> Instance["实例管理（Instances）"]
    Instance --> I1["列表查看<br/>名称/关联上游/认证模式/30天请求量/最后请求时间"]
    Instance --> I2["创建实例<br/>选择上游 + 名称 + 认证模式"]
    Instance --> I3["编辑实例<br/>修改名称/认证模式/会话分析开关"]
    Instance --> I4["删除实例"]
    Instance --> I5["调试面板<br/>展示完整代理 URL"]

    Admin --> Log["日志审计（Log Audit）"]
    Log --> L1["多维筛选<br/>时间范围/上游/实例/状态码/会话 ID"]
    Log --> L2["请求分页列表"]
    Log --> L3["双视角报文查看<br/>调用方 vs 上游"]
    Log --> L4["流式响应还原"]
    Log --> L5["执行链路时间线"]

    Admin --> Session["会话分析（Session Analysis）"]
    Session --> S1["实例级聚合<br/>会话数量/请求数量/时间分布"]
    Session --> S2["会话级下钻<br/>单会话的请求序列"]
    Session --> S3["请求级详情<br/>跳转到日志审计"]

    Proxy --> P1["路径前缀路由<br/>/{pathPrefix}/... → 匹配实例"]
    Proxy --> P2["认证替换"]
    P2 --> F1["fixed 模式：替换 Authorization 头"]
    P2 --> P3["passthrough 模式：透传客户端请求头"]
    Proxy --> P4["请求转发"]
    P4 --> P5["URL 路径去重<br/>自动处理 baseUrl 与请求路径的重叠"]
    P4 --> P6["协议透明转发<br/>请求体 Buffer 透传，不做 JSON 解析"]
    P4 --> P7["HTTP 方法透传"]
    Proxy --> SSE["SSE 流式穿透"]
    SSE --> S4["禁用 Nginx buffering（/gateway/*）"]
    SSE --> S5["实时推送，不缓存全部响应再转发"]
    Proxy --> Logging["日志记录"]
    Logging --> J1["异步写入不阻塞代理响应"]
    Logging --> J2["四段报文全量记录"]
```

---

### 6. 产品术语表

| 术语 | 定义 |
|---|---|
| **上游（Upstream）** | 一个 LLM 提供商的接入定义，包含协议类型、API 地址和认证密钥 |
| **网关实例（Gateway Instance）** | 上游的一个具名接入点，有独立的路由前缀和认证模式 |
| **pathPrefix** | 实例的唯一路由标识，代理请求路径中携带，形如 `openai-default` |
| **认证模式** | `fixed`：网关代持 Key；`passthrough`：透传客户端 Key |
| **会话（Session）** | 由请求头 `session_id` 标识的一组 LLM 请求的聚合 |
| **SSE（Server-Sent Events）** | LLM 流式输出的传输协议，网关需实时穿透不可阻塞 |
| **双视角报文** | 调用方视角（客户端→网关）vs 上游视角（网关→上游）的请求/响应四段报文 |
| **流式响应还原** | 将多个 SSE chunk 拼接为完整 LLM 响应文本的处理过程 |
| **执行链路时间线** | 从 LLM 响应中自动提取的关键节点序列（Tool Call、推理步骤等） |

---

## 二. 产品详细设计

### 1. 产品设计原则

| 原则 | 说明 | 在产品中的体现 |
|---|---|---|
| **专注最小职责** | 网关只做三件事：路由、认证、日志，不做请求内容层面的理解和处理 | 请求体 Buffer 透传，不做 JSON 解析，协议版本无关 |
| **协议透明** | 对上游 LLM 协议的变更零感知，不承担协议翻译或适配职责 | 增删 LLM 供应商不影响网关本身，只需配置上游即可 |
| **可观测内建** | 每笔请求自动记录完整报文，无需应用额外配置或埋点 | 四段报文全量记录，开箱即用，非功能可选 |
| **无侵入集成** | AI 应用不改代码、不引入 SDK，仅需修改 API endpoint 即可接入 | 兼容 OpenAI / Anthropic 原生接口格式，无缝切换 |

### 2. 产品集成视图

网关与周边系统的交互关系（产品视角，非部署拓扑）：

```mermaid
graph LR
    subgraph 管理角色
        Admin[平台管理员]
        Auditor[安全审计员]
    end

    subgraph 调用角色
        App[AI 应用]
    end

    subgraph 网关
        GW[LLM 网关]
    end

    subgraph 外部系统
        LLM[上游 LLM 提供商<br/>OpenAI / Anthropic]
        LOG[(请求日志<br/>ClickHouse)]
    end

    Admin -->|配置上游和实例| GW
    App -->|"/gateway/{pathPrefix}/..."| GW
    GW -->|转发 LLM 请求| LLM
    LLM -->|返回响应| GW
    GW -.->|异步记录| LOG
    Auditor -->|查询检索| LOG
```

各角色与网关的交互：

| 角色 | 交互方式 | 做什么 |
|---|---|---|
| **平台管理员** | 管理面板（/upstreams, /instances） | 配置 LLM 提供商接入、创建实例、管理认证 |
| **AI 应用** | HTTP API（/gateway/{pathPrefix}/...） | 调用 LLM，网关透明处理认证和转发 |
| **安全审计员** | 管理面板（/logs, /analysis） | 检索日志、追溯请求、审计分析 |

### 3. 产品范围边界

| 维度 | 范围内 | 范围外（明确不做） |
|---|---|---|
| **协议支持** | OpenAI-compatible、Anthropic | 自定义协议、gRPC、WebSocket |
| **认证模式** | `fixed`（代持 Key）、`passthrough`（透传） | OAuth2 / OIDC 第三方鉴权集成 |
| **日志覆盖** | 全量 HTTP 请求/响应四段报文 | 请求内容审核、敏感信息脱敏 |
| **会话识别** | 基于请求头 `session_id` 聚合 | 基于请求体内容自动提取会话标识 |
| **转发策略** | 路径前缀匹配到单一实例 | 负载均衡、灰度发布、熔断降级 |
| **数据处理** | 报文记录与展示 | Token 计数、成本核算、用量预测 |
