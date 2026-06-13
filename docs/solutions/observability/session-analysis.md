# 会话分析 — 技术方案
> 日期：2026-06-13
> 关联：[requirements/observability/session-analysis.md](../../requirements/observability/session-analysis.md)

## 1. 数据模型

### 1.1 ClickHouse 表

`session_summary`（AggregatingMergeTree，`clickhouse_migrations/0004_recreate_session_summary_aggregating.sql`）：

```sql
CREATE TABLE session_summary (
  session_id   String,
  instance_id  UInt32,
  instance_name AggregateFunction(anyState, String),
  request_count AggregateFunction(countState, UInt64),
  first_request_at AggregateFunction(minState, DateTime64(3)),
  last_request_at  AggregateFunction(maxState, DateTime64(3))
) ENGINE = AggregatingMergeTree()
ORDER BY (instance_id, session_id);
```

### 1.2 物化视图

```sql
CREATE MATERIALIZED VIEW session_summary_mv TO session_summary AS
SELECT
  session_id,
  instance_id,
  anyState(instance_name) AS instance_name,
  countState(*) AS request_count,
  minState(timestamp) AS first_request_at,
  maxState(timestamp) AS last_request_at
FROM request_log
WHERE session_id != ''
GROUP BY instance_id, session_id;
```

- `session_id` 从请求头中提取（配置的 session 头部名），空 session_id 不参与聚合
- AggregatingMergeTree 自动合并同 key 的行，查询时需使用 `-Merge` 后缀函数

### 1.3 配置存储

在 PostgreSQL `gateway_instance` 表的 `analysis_config` JSONB 字段中：

```json
{
  "enabled": true,
  "sessionHeader": "X-Session-ID"
}
```

## 2. API 端点

### 2.1 会话列表

```
GET /api/admin/instances/:instanceId/analysis/sessions
```

参数：

| 参数 | 类型 | 说明 |
|---|---|---|
| `page` | number | 页码 |
| `page_size` | number | 每页条数 |

返回分页的会话摘要列表（`clickhouse.ts:354`）：

```sql
SELECT
  session_id,
  countMerge(request_count) AS request_count,
  anyMerge(instance_name) AS instance_name,
  minMerge(first_request_at) AS first_request_at,
  maxMerge(last_request_at) AS last_request_at
FROM session_summary
WHERE instance_id = {instanceId}
GROUP BY session_id
ORDER BY last_request_at DESC
LIMIT {page_size} OFFSET {offset}
```

### 2.2 会话内请求列表

```
GET /api/admin/analysis/sessions/requests
```

参数：

| 参数 | 类型 | 说明 |
|---|---|---|
| `session_id` | string | 会话 ID |
| `instance_id` | number | 实例 ID |
| `page` | number | 页码 |
| `page_size` | number | 每页条数 |

返回该会话内所有请求（`clickhouse.ts:407`）：

```sql
SELECT (轻量字段列表)
FROM request_log
WHERE session_id = {sessionId}
  AND instance_id = {instanceId}
ORDER BY timestamp ASC
LIMIT {page_size} OFFSET {offset}
```

- 按时间戳升序排列，呈现请求发生的真实顺序
- 排除大字段，仅返回列表所需的轻量列

## 3. 前端实现

### 3.1 页面组件（`AnalysisPage.tsx`）

- 左侧实例菜单：通过 `GET /api/admin/instances` 获取所有实例，过滤 `analysisConfig.enabled === true` 的实例
- 选择实例后加载会话列表，切换实例时清空当前会话选择
- 会话表格列：session_id、请求数量、首次/最后请求时间、操作按钮

### 3.2 会话详情（嵌套抽屉）

- 点击会话的"详情"按钮，打开嵌套 `Drawer`
- 左侧请求列表菜单：调用 `getSessionRequests()` 获取该会话的所有请求
- 点击请求后右侧加载 `LogDetailDrawer` 组件（复用日志审计的详情组件）
- 支持在请求列表中连续切换，每次切换调用 `getLogDetail(requestId)`

## 4. 日志写入时的 session_id 提取

在代理请求处理过程中（`backend/src/routes/gateway.ts`），从请求头中提取 session_id：

1. 根据请求路径匹配网关实例，读取实例的 `analysisConfig.sessionHeader`
2. 从请求头中提取对应头部的值作为 `session_id`
3. 写入 ClickHouse 时包含 `session_id` 字段
4. 物化视图自动更新 `session_summary`

## 5. 数据流

```
客户端请求 → gateway 代理
  → 提取 X-Session-ID 头部 → session_id
  → 写入 request_log (含 session_id)
  → 物化视图自动聚合 → session_summary

用户 → AnalysisPage
  → GET /api/admin/instances → 过滤已启用分析的实例
  → 选择实例 → GET /api/admin/instances/:id/analysis/sessions → 会话列表
  → 选择会话 → GET /api/admin/analysis/sessions/requests → 请求列表
  → 选择请求 → GET /api/admin/logs/:id?timeline=true → LogDetailDrawer
```
