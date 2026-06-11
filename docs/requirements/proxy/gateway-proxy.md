# 网关反向代理需求

> 状态：已实现
> 日期：2025-06-11
> 关联：[system-overview](../architecture/system-overview.md)

## 1. 背景

AI 应用需要对接多个 LLM 提供商（OpenAI 兼容、Anthropic 兼容）。直接对接存在以下问题：

- 各提供商的 API 认证方式不同（Authorization 头 vs x-api-key 头）
- 缺乏统一的请求日志审计能力
- API key 分散管理，安全风险高

网关作为反向代理，在 AI 应用和上游 LLM 之间统一处理认证、路由、日志。

## 2. 目标

- 通过路径前缀路由到不同上游，AI 应用只需知道网关地址
- 支持两种认证模式：网关代持 key 或透传客户端 key
- 完整记录所有请求/响应的 HTTP 原文到 ClickHouse
- 支持 SSE 流式响应的透明转发

## 3. 功能范围

### 3.1 上游管理

- 配置上游 LLM 提供商：名称、协议（openai / anthropic）、base URL、API key
- 支持 CRUD 操作

### 3.2 网关实例管理

- 基于上游创建网关实例，每个实例自动生成唯一 pathPrefix 作为路由标识
- 实例配置认证模式：`fixed`（网关代持）或 `passthrough`（透传）
- 实例配置分析开关：`enabled` + `sessionHeaderName`，用于从请求头提取 session_id
- 实例列表展示 30 天内请求数量及最近请求时间
- 支持 CRUD 操作

### 3.3 请求代理

- 路由规则：`POST /gateway/{pathPrefix}/v1/chat/completions` 或 `POST /gateway/{pathPrefix}/v1/messages`
- 根据 pathPrefix 查找 gateway_instance，JOIN upstream_llm 获取上游地址和 key
- 请求体以原始 Buffer 转发，不做 JSON 解析

### 3.4 认证模式

**fixed 模式：**
- OpenAI 协议：用 upstream.api_key 替换请求的 `Authorization: Bearer {key}`
- Anthropic 协议：用 upstream.api_key 替换请求的 `x-api-key`

**passthrough 模式：**
- 原样转发客户端的认证头，不修改

### 3.5 响应处理

**流式响应（Content-Type: text/event-stream）：**
- 通过 `reply.raw` 逐 chunk 透传，不缓存完整响应体
- 透传完成后收集所有 chunk 拼接为完整字符串，写入 ClickHouse

**非流式响应：**
- 完整读取响应体后返回客户端
- 原始响应体写入 ClickHouse

### 3.6 超时与错误处理

- 上游请求超时：`UPSTREAM_TIMEOUT_MS`（默认 240s），超时返回 504
- 上游连接失败：返回 502
- 实例未找到：返回 502
- 所有错误均记录 error_msg 到 ClickHouse

## 4. 非功能需求

- 请求体不解析为 JSON，保持 Buffer 格式，确保协议透明
- 日志写入为异步操作，不阻塞代理响应路径
- 移除 `content-encoding` 和 `transfer-encoding` 响应头，避免 Nginx 缓冲干扰

## 5. 验收标准

- [ ] 配置上游和实例后，可通过 pathPrefix 成功转发请求
- [ ] fixed 模式下 API key 被正确替换
- [ ] passthrough 模式下客户端 key 原样到达上游
- [ ] SSE 流式响应实时透传到客户端，无缓冲
- [ ] 每个请求（含错误）均写入 ClickHouse request_log 表
- [ ] 超时时返回 504，连接失败返回 502
