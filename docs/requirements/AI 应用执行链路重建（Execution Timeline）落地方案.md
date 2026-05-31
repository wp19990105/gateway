# AI 应用执行链路重建（Execution Timeline）落地方案

## Context

基于 [AI 应用执行链路重建（Execution Timeline）方案](./AI%20应用执行链路重建（Execution%20Timeline）方案.md) 中的需求文档，在现有网关日志基础上构建 Session 聚合、Execution Timeline、Tool Call 重建三大核心能力。需求文档是指导方向，具体实现根据代码库现状逐步确认。

当前系统已具备：完整的 request_log（ClickHouse）、OpenAI/Anthropic 双协议代理、前端流式重建工具。缺失：Session 概念、请求关联、Tool Call 结构化提取、Timeline 展示。

## 核心约束

- `request_log` 保持原始日志不变，所有推断数据存入新表
- Session ID 从请求头提取（MVP 支持 `x-claude-code-session-id`），通过界面配置
- 协议解析放后端，新增统一中间模型
- 解析后置：Timeline 查询时按需从 request_log 解析，网关保持轻量
- 推断算法可配置修改

## 技术选型

| 层 | 选择 | 原因 |
|---|------|------|
| 新表 (Session 元数据) | PostgreSQL (Drizzle) | 管理操作、状态更新、关联查询 |
| 新表 (Timeline 事件) | ClickHouse | 大量事件聚合、按 Session+时间范围扫描 |
| 时序图渲染 | Mermaid (sequence diagram) | 轻量、声明式、支持多角色交互、React 集成好 |
| 协议解析 | 后端 TypeScript 模块 | 统一中间模型、可扩展 |

## 数据模型设计

### PostgreSQL 新表 (backend/src/schema.ts)

```sql
-- session 元数据表
CREATE TABLE session (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id VARCHAR NOT NULL UNIQUE,       -- 从请求头提取的 session ID
  instance_id UUID REFERENCES gateway_instance(id),
  first_seen TIMESTAMPTZ NOT NULL,          -- 首次请求时间
  last_seen TIMESTAMPTZ NOT NULL,           -- 最后请求时间
  request_count INT DEFAULT 0,              -- 请求总数（定期更新）
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

### ClickHouse 新表 (clickhouse_migrations/)

```sql
-- timeline_event 表，存储推断后的结构化事件
CREATE TABLE timeline_event (
  session_id String,
  event_id String,                -- 事件唯一 ID
  timestamp DateTime64(3),        -- 事件发生时间
  event_type LowCardinality(String),  -- user_input, llm_call, tool_use, tool_result
  actor LowCardinality(String),       -- user, ai_app, llm, tool
  request_id String,                   -- 关联 request_log
  parent_event_id String DEFAULT '',   -- 关联父事件（tool_use → tool_result）
  metadata String DEFAULT '',          -- JSON: 协议特定信息（tool_name, tool_input, model 等）
  status_code UInt16 DEFAULT 0,
  latency_ms UInt32 DEFAULT 0
) ENGINE = MergeTree()
ORDER BY (session_id, timestamp);
```

### request_log 表变更

```sql
-- 新增 session_id 列，proxy 写入时记录，查询时直接 WHERE session_id = 'xxx'
ALTER TABLE request_log ADD COLUMN IF NOT EXISTS session_id String DEFAULT '';
```

## 实现步骤

### Step 1: 协议解析模块 (backend/src/services/protocol-parser/)

新建统一协议解析层，将 OpenAI/Anthropic 请求/响应体转为中间模型。

文件：

- `types.ts` — 统一中间模型类型定义

```ts
// 统一消息结构
interface UnifiedMessage {
  role: "user" | "assistant" | "system";
  content: UnifiedContentBlock[];
}

// 统一内容块
type UnifiedContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "tool_result"; tool_use_id: string; content: string }
  | { type: "thinking"; thinking: string };

// 协议类型
type Protocol = "openai" | "anthropic";
```

- `openai-parser.ts` — OpenAI 协议到中间模型转换
  - 解析 `messages` 数组（role, content, tool_calls）
  - 解析响应 `choices[].message`（content, tool_calls）

- `anthropic-parser.ts` — Anthropic 协议到中间模型转换
  - 解析 `messages` 数组（role, content blocks: text, tool_use, tool_result）
  - 解析响应 `content` blocks（text, tool_use, thinking）

- `index.ts` — 统一的 parseRequest / parseResponse 入口，按 protocol 字段分发

### Step 2: ClickHouse 迁移

- `backend/clickhouse_migrations/0002_add_session_id_to_request_log.sql` — request_log 加 session_id 列
- `backend/clickhouse_migrations/0003_create_timeline_event.sql` — 创建 timeline_event 表

### Step 3: PostgreSQL 迁移 (Drizzle)

- 在 `backend/src/schema.ts` 中添加 `session` 表定义
- 运行 `pnpm drizzle-kit generate` 生成迁移

### Step 4: Session 聚合服务 (backend/src/services/timeline/)

文件：

- `session-service.ts` — Session 管理
  - `ensureSession(sessionId, instanceId)`: 查询或创建 session 记录
  - `listSessions(filters)`: 分页查询 session 列表
  - `getSessionDetail(sessionId)`: Session 详情

- `timeline-builder.ts` — Timeline 构建核心逻辑
  - `buildTimeline(sessionId)`:
    1. 从 ClickHouse 查询该 session 的所有 request_log（按 timestamp 排序）
    2. 解析每个请求的 request_body 和 response_body
    3. 识别请求类型（用户输入 / tool 结果 / 混合）
    4. 生成 timeline_event 列表
    5. 缓存结果（可选）

- `interaction-group.ts` — Interaction Group 识别（可配置策略）
  - 默认策略：检测请求体最后一个 user 消息是否含 tool_result block
    - 不含 → 新 Interaction Group 开始
    - 含 → 属于当前 Interaction Group（tool 循环）

### Step 5: Admin API 扩展 (backend/src/routes/admin.ts)

新增端点：

- `GET /api/admin/sessions` — Session 列表（分页、过滤）
- `GET /api/admin/sessions/:sessionId` — Session 详情 + 统计
- `GET /api/admin/sessions/:sessionId/timeline` — Timeline 事件列表

### Step 6: ClickHouse 查询函数扩展 (backend/src/clickhouse.ts)

新增函数：

- `queryLogsBySession(sessionId)`: 查询某个 session 的所有请求日志
- `insertTimelineEvents(events[])`: 批量写入 timeline 事件（可选缓存）
- `queryTimelineEvents(sessionId)`: 查询 timeline 事件

### Step 7: 前端 Session 列表页 (frontend/src/pages/SessionPage.tsx)

- 表格展示：Session ID、首次/最后请求时间、请求数、活跃状态
- 过滤：时间范围、实例
- 点击进入 Timeline 详情

### Step 8: 前端 Timeline 详情页 (frontend/src/pages/TimelinePage.tsx)

- 使用 **Mermaid** 渲染 sequence diagram
- 参与者：User、AI App、LLM、Tool（按实际角色动态添加）
- 事件映射到 Mermaid sequence：

  ```
  sequenceDiagram
    participant U as User
    participant A as AI App (Claude Code)
    participant L as LLM (claude-sonnet-4-6)
    participant T as Tool (read_file)

    U->>A: "帮我重构这个文件"
    A->>L: POST /messages (包含用户消息)
    L-->>A: tool_use: read_file(path="foo.ts")
    A->>T: read_file("foo.ts")
    T-->>A: <文件内容>
    A->>L: POST /messages (含 tool_result)
    L-->>A: tool_use: edit_file(...)
    ...
  ```

- 点击 Mermaid 节点可展开查看原始请求/响应详情
- 显示 Interaction Group 边界（可选切换）

### Step 9: 前端 API 层扩展 (frontend/src/services/api.ts + types/index.ts)

- 新增 API 函数：`getSessions`, `getSessionDetail`, `getSessionTimeline`
- 新增类型定义

### Step 10: 路由注册 (frontend/src/App.tsx)

- `/sessions` → SessionPage
- `/sessions/:sessionId` → TimelinePage

## 关键技术点

### Session ID 提取

在 proxy 中，从 `req.headers["x-claude-code-session-id"]` 提取（MVP 硬编码，后续可配置）。如果请求携带 session ID，写入 request_log 的 session_id 列。

### Tool Call 跨请求匹配

Tool use 和 tool result 发生在不同请求中，通过解析请求体中的 content blocks 匹配：

1. 解析响应体，提取所有 `tool_use` 块及其 `id`
2. 解析后续请求的请求体，查找 `tool_result` 块中的 `tool_use_id`
3. 相同 id 的配对组成完整的 tool call 链路

### Interaction Group 推断算法（可配置）

默认策略（适用于 Claude Code）：

1. 获取 session 下所有请求，按时间排序
2. 解析每个请求的 request_body 中的 messages
3. 找到最后一个 `role: "user"` 的消息
4. 检查该消息的 content 是否包含 `tool_result` block：
   - 不含 → 用户新输入，标记为 Interaction Group 起点
   - 含 → 属于 tool 循环的延续
5. 将 LLM 响应中产生的 tool_use 调用归属于当前 Group

策略通过配置对象注入，后续可替换为不同的识别逻辑。

### 性能考虑

- Timeline 构建是一次性解析，结果可缓存到 `timeline_event` 表
- 首次查询时构建并写入，后续查询直接读取
- 新请求到达时，增量追加到 `timeline_event` 表（或标记缓存失效）

## 修改的文件清单

| 操作 | 文件 | 说明 |
|------|------|------|
| NEW | `backend/src/services/protocol-parser/types.ts` | 统一协议中间模型类型 |
| NEW | `backend/src/services/protocol-parser/openai-parser.ts` | OpenAI 协议解析器 |
| NEW | `backend/src/services/protocol-parser/anthropic-parser.ts` | Anthropic 协议解析器 |
| NEW | `backend/src/services/protocol-parser/index.ts` | 解析器入口 |
| NEW | `backend/src/services/timeline/session-service.ts` | Session 管理 |
| NEW | `backend/src/services/timeline/timeline-builder.ts` | Timeline 构建 |
| NEW | `backend/src/services/timeline/interaction-group.ts` | Interaction Group 识别 |
| NEW | `backend/clickhouse_migrations/0002_add_session_id_to_request_log.sql` | request_log 加 session_id 列 |
| NEW | `backend/clickhouse_migrations/0003_create_timeline_event.sql` | Timeline 事件表迁移 |
| MODIFY | `backend/src/schema.ts` | 添加 session 表定义 |
| MODIFY | `backend/src/clickhouse.ts` | 新增 Session 查询 + Timeline 事件写入/查询函数 |
| MODIFY | `backend/src/routes/admin.ts` | 新增 Session/Timeline API 端点 |
| MODIFY | `backend/src/routes/proxy.ts` | 提取 Session ID |
| NEW | `frontend/src/pages/SessionPage.tsx` | Session 列表页 |
| NEW | `frontend/src/pages/TimelinePage.tsx` | Timeline 详情页（Mermaid 时序图） |
| MODIFY | `frontend/src/App.tsx` | 添加路由 |
| MODIFY | `frontend/src/services/api.ts` | 添加 API 函数 |
| MODIFY | `frontend/src/types/index.ts` | 添加类型 |

## 验证方式

1. **后端单元测试**：测试协议解析器对 OpenAI/Anthropic 请求/响应的解析正确性
2. **后端集成测试**：通过 mock-upstream 模拟 Claude Code 的多轮 tool call 交互，验证 Timeline 构建正确
3. **E2E 测试**：完整流程 — mock-upstream 产生日志 → 后端构建 Timeline → 前端渲染时序图
4. **手动验证**：在前端 Session 列表中选择一个 Session，查看时序图是否正确展示用户→LLM→Tool 的交互过程
