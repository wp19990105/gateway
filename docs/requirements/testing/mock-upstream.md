# Mock LLM 服务技术规格

## 1. 项目概述
实现一个支持 OpenAI Chat Completions API 和 Anthropic Messages API 的 Mock 服务，提供 Web UI 来动态管理响应规则，支持流式和非流式响应,即可以单独使用，也可以配合e2e测试。服务使用 TypeScript + Fastify 实现，通过 Docker 部署。

## 2. 功能需求

### 2.1 支持的 API 端点
- **OpenAI 风格**：`POST /v1/chat/completions`
- **Anthropic 风格**：`POST /v1/messages`

### 2.2 规则匹配与响应
- 从请求中提取用户输入：
  - 取 `messages` 数组中 **最后一条** `role=user` 的 `content` 字段（OpenAI 和 Anthropic 的 messages 结构相同，都有 role/content）
  - 若没有用户消息，则用空字符串匹配
- 匹配方式：
  - 支持 **包含（contains）**：用户输入包含指定子串
  - 支持 **正则（regex）**：用户输入匹配正则表达式
- 匹配顺序：按规则列表的 **顺序**，命中第一条即停止
- 默认响应：未命中任何规则时，返回配置的默认响应内容（固定文本，非流式）
- **响应内容**：每条规则配置固定文本，不支持变量插值
- **无延迟模拟**：不添加额外延迟
- **无错误模拟**：始终返回 HTTP 200（除非服务内部错误）

### 2.3 流式响应细节（请求中 `stream: true`）
- 将响应文本按 **字符** 逐个拆分
- 每个字符作为一个 chunk 发送
- 相邻 chunk 间隔 **20ms**
- Chunk 格式：
  - OpenAI: `data: {"id":"mock-id","object":"chat.completion.chunk","choices":[{"delta":{"content":"X"},"index":0,"finish_reason":null}]}`
  - Anthropic: `data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"X"}}`
- 最后发送结束标志：
  - OpenAI: `data: [DONE]`
  - Anthropic: `data: {"type":"message_stop"}`（根据 Anthropic 规范，最后一个是 `message_stop` 事件）
- 若请求中 `stream` 为 `false` 或未传，返回完整 JSON 响应（非流式）

### 2.4 非流式响应格式
根据请求的 API 类型，自动包装为对应的完整响应对象：
- **OpenAI**: 标准 `ChatCompletion` 对象（包含 `id`, `choices`, `usage` 等）
- **Anthropic**: 标准 `Message` 对象（包含 `id`, `type`, `role`, `content`, `usage` 等）

使用静态占位值（如 `mock-id`, `usage` 默认为 0 或 1）。

## 3. 技术规格

### 3.1 技术栈
- Runtime: Node.js 20+
- Framework: Fastify
- Language: TypeScript (编译到 CommonJS)
- Persistence: JSON 文件 (`config.json`)
- Frontend: 原生 HTML/CSS/JS (嵌入在服务中)

### 3.2 项目结构
llm根据实际情况规划

### 3.3 使用配置文件保存mock规则，配置文件格式 (`config.json`)
```json
{
  "defaultResponse": "No matching rule. I'm a mock LLM.",
  "rules": [
    {
      "id": "uuid-1",
      "name": "问候语",
      "matchType": "contains",
      "pattern": "你好",
      "responseText": "你好！我是 Mock AI。",
      "stream": true
    },
    {
      "id": "uuid-2",
      "name": "天气正则",
      "matchType": "regex",
      "pattern": "天气.*(今天|明天)",
      "responseText": "今天天气晴朗，温度 25°C。",
      "stream": false
    }
  ]
}
```
- `matchType` 可选值: `"contains"` | `"regex"`
- 规则顺序即数组顺序
- `id` 用于编辑/删除，UI 生成时使用 `crypto.randomUUID()`

### 3.4 后端 API（供 UI 使用）

- 每次修改立即写入 `config.json` 并生效（内存中也同步更新）

### 3.5 规则匹配实现细节
- 加载配置时，将正则表达式的 `pattern` 字符串编译为 `RegExp` 对象
- 匹配函数：`function matchRule(rule: Rule, userInput: string): boolean`
- 对于 `contains` 使用 `userInput.includes(rule.pattern)`
- 对于 `regex` 使用 `new RegExp(rule.pattern).test(userInput)`

## 4. UI 管理界面规格

### 4.1 路径与访问
- 访问地址: `http://<host>:<port>/mockllm`
- 无鉴权

### 4.2 页面功能
- **规则列表**：表格显示（名称、匹配类型、匹配模式、响应内容），支持拖拽排序
- **添加规则**：表单填写（名称、匹配类型/模式、响应内容）
- **编辑规则**：点击行编辑，弹窗修改
- **删除规则**：每行有删除按钮，确认后删除
- **设置默认响应**：单独区域文本框，保存即生效
- **测试面板**：底部区域，输入模拟的用户消息，点击测试 → 显示命中的规则（或默认）以及响应内容（非流式预览）

### 4.3 交互接口
前端直接调用后端 API，无需任何认证。

## 5. 流式实现技术细节

### 5.1 Fastify 实现 SSE 示例
```typescript
// 使用 fastify 的 reply.raw 直接写入
reply.raw.writeHead(200, {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  'Connection': 'keep-alive'
});

for (const char of responseText) {
  const chunk = buildChunk(char, apiType); // 根据 API 类型构建
  reply.raw.write(`data: ${JSON.stringify(chunk)}\n\n`);
  await sleep(20);
}
reply.raw.write(`data: ${END_MARKER}\n\n`);
reply.raw.end();
```

### 5.2 结束标志
- OpenAI: `data: [DONE]\n\n`
- Anthropic: `data: {"type":"message_stop"}\n\n`

## 6. Docker 部署

使用docker构建服务，使用docker compose启动服务，该服务既可以配合e2e使用，也可以单独启动使用

### 6.3 环境变量
- `PORT`: 服务端口，默认 `8080`

## 7. 验收测试用例

### 7.1 基础功能
1. 启动服务，访问 `/mockllm` 显示 UI。
2. 添加一条规则：匹配类型 contains，模式 "test"，响应 "ok"，流式 true。
3. 发送 POST `/v1/chat/completions` 请求：
   ```json
   {"messages":[{"role":"user","content":"this is a test"}], "stream":false}
   ```
   返回 JSON 中 choices[0].message.content 应为 "ok"。
4. 再次请求加上 `"stream":true`，应收到多个 SSE chunk，每字符间隔 20ms，最终结束。

### 7.2 正则匹配
添加规则：`matchType=regex`, `pattern=^hello\s+(\w+)`, 响应 "hello $1"，测试用户输入 "hello world"，应匹配并响应（$1 不支持变量，忽略捕获组，只返回固定配置文本）。

### 7.3 顺序和默认
规则1: pattern="a"，规则2: pattern="ab"。用户输入 "ab" 应命中规则1。删除所有规则，请求应命中默认响应。

### 7.4 Anthropic 兼容
`POST /v1/messages` 类似请求体（`messages` 结构一致），响应格式须符合 Anthropic 规范（非流式和流式都需验证）。

### 7.5 持久化
通过 UI 修改规则，重启容器，规则应保留（因为 config.json 挂载）。

