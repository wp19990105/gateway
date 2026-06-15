# 会话分析 — 技术方案
> 日期：2026-06-15
> 关联：[requirements/observability/session-analysis.md](../../requirements/observability/session-analysis.md)

## 1. 问题描述

运营人员在分析用户行为时需要按会话维度聚合请求，查看同一个 Session ID 下的完整请求序列。单条日志查询无法满足"按会话浏览"的需求，需要一套从会话聚合到请求详情的完整浏览链路。

## 2. 方案设计

### 2.1 数据模型

#### ClickHouse 表

`session_summary`（AggregatingMergeTree）：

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

#### 物化视图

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

#### 配置存储

在 PostgreSQL `gateway_instance` 表的 `analysis_config` JSONB 字段中：

```json
{
  "enabled": true,
  "sessionHeader": "X-Session-ID"
}
```

### 2.2 API 端点

#### 会话列表

```
GET /api/admin/instances/:instanceId/analysis/sessions
```

参数：

| 参数 | 类型 | 说明 |
|---|---|---|
| `page` | number | 页码 |
| `page_size` | number | 每页条数 |

返回分页的会话摘要列表：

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

#### 会话内请求列表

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

返回该会话内所有请求：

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

### 2.3 前端实现

#### 页面组件

- 左侧实例菜单：通过 `GET /api/admin/instances` 获取所有实例，过滤 `analysisConfig.enabled === true` 的实例
- 选择实例后加载会话列表，切换实例时清空当前会话选择
- 会话表格列：session_id、请求数量、首次/最后请求时间、操作按钮

#### 会话详情（嵌套抽屉）

- 点击会话的"详情"按钮，打开嵌套 `Drawer`
- 左侧请求列表菜单：调用 `getSessionRequests()` 获取该会话的所有请求
- 点击请求后右侧加载日志详情组件（复用日志审计的详情组件）
- 支持在请求列表中连续切换，每次切换调用 `getLogDetail(requestId)`

### 2.4 日志写入时的 session_id 提取

在代理请求处理过程中，从请求头中提取 session_id：

1. 根据请求路径匹配网关实例，读取实例的 `analysisConfig.sessionHeader`
2. 从请求头中提取对应头部的值作为 `session_id`
3. 写入 ClickHouse 时包含 `session_id` 字段
4. 物化视图自动更新 `session_summary`

### 2.5 数据流

```
客户端请求 → gateway 代理
  → 提取 X-Session-ID 头部 → session_id
  → 写入 request_log (含 session_id)
  → 物化视图自动聚合 → session_summary

用户 → 会话分析页
  → GET /api/admin/instances → 过滤已启用分析的实例
  → 选择实例 → GET /api/admin/instances/:id/analysis/sessions → 会话列表
  → 选择会话 → GET /api/admin/analysis/sessions/requests → 请求列表
  → 选择请求 → GET /api/admin/logs/:id?timeline=true → 日志详情组件
```

## 3. 风险与约束

- **物化视图延迟**：AggregatingMergeTree 的合并是异步的，刚写入的日志可能不会立即出现在会话列表中，存在秒级延迟
- **会话大小**：单个会话超1000条请求时，请求列表需支持分页，嵌套抽屉内的频繁切换可能产生较多 API 调用
- **session_id 缺失**：未配置 session 头部或请求头中缺少对应头部的请求，`session_id` 为空，不参与会话聚合
- **已删除实例的会话数据**：实例被删除后，ClickHouse 中已有的会话数据在 TTL（180 天）内保留，但前端不再展示（仅显示已启用分析且存在的实例）
- **跨实例会话**：当前不支持同一 session_id 跨多个实例聚合，每个会话严格归属于一个实例
