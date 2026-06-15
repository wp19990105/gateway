# 日志审计 — 技术方案
> 日期：2026-06-15
> 关联：[requirements/observability/log-audit.md](../../requirements/observability/log-audit.md)

## 1. 问题描述

网关全量流量记录到 ClickHouse 后，运营人员需要一个可观测面板来查询、筛选和查看请求日志详情，包括完整的 HTTP 报文、双视角（调用方↔网关 / 网关↔上游）对比、流式响应内容还原，以及单次调用的执行链路。

## 2. 方案设计

### 2.1 数据来源

日志数据存储在 ClickHouse `request_log` 表，字段定义见 [data-model](../../architecture/data-model.md)。

### 2.2 日志列表查询

#### API 端点

```
GET /api/admin/logs
```

查询参数：

| 参数 | 类型 | 说明 |
|---|---|---|
| `start_time` | ISO string | 时间范围起 |
| `end_time` | ISO string | 时间范围止 |
| `status_code` | number | 状态码精确匹配 |
| `instance_id` | string | 网关实例 ID（instanceId） |
| `path_search` | string | 路径 LIKE 模糊匹配 |
| `page` | number | 页码，默认 1 |
| `page_size` | number | 每页条数，默认 20 |

#### ClickHouse 查询

```
SELECT (轻量字段列表，排除 request_body, response_body, headers)
FROM request_log
WHERE 1=1
  [AND timestamp >= {start_time}]
  [AND timestamp <= {end_time}]
  [AND status_code = {status_code}]
  [AND instance_id = {instance_id}]
  [AND path LIKE '%{path_search}%']
ORDER BY timestamp DESC
LIMIT {page_size} OFFSET {(page-1)*page_size}
```

- 先用 `count()` 查询获取总数，再查分页数据
- 列表查询排除大字段（request_body, response_body, request_headers, response_headers, caller_request_line, upstream_request_line），仅返回展示所需的轻量列
- 参数化查询，不拼接 SQL 字符串

### 2.3 日志详情查询

#### API 端点

```
GET /api/admin/logs/:requestId
```

返回该请求的全部字段，包含完整的 request_body、response_body、所有 headers 和 request lines。

#### ClickHouse 查询

```
SELECT * FROM request_log WHERE request_id = {requestId}
```

单条查询，返回完整行数据。当查询参数 `?timeline=true` 时，同时调用 `computeTimeline()` 和 `generateSequenceDSL()` 附加执行链路数据。

### 2.4 前端实现

#### 页面组件

- 筛选栏：Ant Design `RangePicker`（showTime）+ `Select`（状态码/实例）+ `Input.Search`（路径搜索）
- 表格：Ant Design `Table`，`onChange` 驱动服务端分页
- 筛选条件变化时重置到第 1 页重新查询
- 点击"详情"→ 打开 `Drawer`，加载日志详情组件

#### 详情组件

- 双视角切换通过 `Segmented` 控件实现
- `caller-gateway` 视角：展示 `caller_request_line` + `request_headers` + `request_body` 以及 `caller_response_line` + `response_headers` + `response_body`
- `gateway-upstream` 视角：展示 `upstream_request_line` + `request_headers`（网关发往上有的请求头已删除 hop-by-hop 头） + `request_body` 以及 `upstream_response_line` + `response_headers` + `response_body`
- 报文格式化函数 `formatHttpMessage(line, headersJson, body)` 将三段拼接为可读文本
- 流式响应检测通过 `isStreamingResponse()` 判断，响应体区域额外提供 Raw/Reconstructed 切换

#### 复制功能

- 优先使用 `navigator.clipboard.writeText()`
- 降级使用 `document.execCommand('copy')`（兼容老浏览器）

### 2.5 数据流

```
用户筛选条件 → 日志列表页 → GET /api/admin/logs?... → 列表查询
  → 列表渲染（轻量字段）
  → 点击"详情" → GET /api/admin/logs/:id?timeline=true
    → 单条日志查询 → 完整日志行
    → computeTimeline() → TimelineEvent[]
    → generateSequenceDSL() → Mermaid DSL
  → 详情组件渲染（双视角报文 + 流式还原 + 执行链路）
```

## 3. 风险与约束

- **大报文渲染**：response_body 超过 100KB 时依赖浏览器原生滚动，极端大小可能卡顿
- **ClickHouse 不可用**：日志查询和详情完全依赖 ClickHouse，不可用时页面降级为空状态
- **双视角请求头差异**：gateway-upstream 视角的请求头是网关发送给上游的头（已替换认证头、删除 hop-by-hop 头），与 caller-gateway 视角的请求头不一致，需在 UI 标注说明
- **分页一致性**：高并发写入时，翻页过程中可能新增日志导致同一查询的不同页之间出现重复或遗漏
