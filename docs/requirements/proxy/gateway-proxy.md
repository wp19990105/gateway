# 网关反向代理需求

> 日期：2025-06-13
> 关联：[tech-overview](../../architecture/tech-overview.md)

## 1. 背景

AI 应用需要对接多个 LLM 提供商（OpenAI 兼容、Anthropic 兼容）。直接对接存在以下问题：

- 各提供商的 API 认证方式不同（Authorization 头 vs x-api-key 头）
- 缺乏统一的请求日志审计能力
- API key 分散管理，安全风险高

网关作为反向代理，在 AI 应用和上游 LLM 之间统一处理认证、路由、日志。

## 2. 目标

- 通过路径前缀路由到不同上游，AI 应用只需知道网关地址
- 支持两种认证模式：网关代持 key 或透传客户端 key
- 完整记录所有请求/响应的 HTTP 原文
- 支持 SSE 流式响应的透明转发

## 3. 功能范围

### 3.1 上游管理

配置上游 LLM 提供商（名称、协议类型、API 地址、API Key），支持 CRUD 操作。

> 详细交互见 [admin-upstream](admin-upstream.md)

### 3.2 网关实例管理

基于上游创建网关实例，每个实例自动生成唯一路由标识。配置认证模式和会话分析等。

> 详细交互见 [admin-instance](admin-instance.md)

### 3.3 请求代理

根据请求路径中的路由标识查找实例，转发到对应上游。支持 URL 路径去重、认证头替换、流式响应透传、超时与错误处理。

> 运行时设计见 [代理运行时](../../tech-specs/proxy/runtime.md)

## 4. 非功能需求

- 请求体以原始 Buffer 转发，不做 JSON 解析，确保协议透明
- 日志写入为异步操作，不阻塞代理响应路径
- 移除 `content-encoding` 和 `transfer-encoding` 响应头，避免 Nginx 缓冲干扰
- 对 DNS 瞬时错误（`EAI_AGAIN`）自动重试，减少因 DNS 抖动导致的 502 误报

## 5. 验收标准

- 配置上游和实例后，可通过 pathPrefix 成功转发请求
- fixed 模式下 API key 被正确替换
- passthrough 模式下客户端 key 原样到达上游
- SSE 流式响应实时透传到客户端，无缓冲
- 每个请求（含错误）均写入日志
- 超时时返回 504，连接失败返回 502
- DNS 瞬时错误自动重试（可配置重试次数）
