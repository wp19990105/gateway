# 完整业务流程 — E2E 测试场景

> 日期：2026-06-16
> 关联需求：[gateway-proxy](../../requirements/proxy/gateway-proxy.md)、[admin-upstream](../../requirements/proxy/admin-upstream.md)、[admin-instance](../../requirements/proxy/admin-instance.md)、[log-audit](../../requirements/observability/log-audit.md)

## 1. 场景概述

管理员从零开始，完成 "创建上游 → 创建网关实例 → 发起代理请求 → 在日志审计页查看请求记录" 的完整端到端业务流程。

## 2. 前置条件

- 启动完整 E2E 环境：backend、frontend、test-postgres、test-clickhouse、mock-upstream
- 每次测试前通过 `resetAll()` 清空所有数据

## 3. 测试场景

### 3.1 完整业务流程（正常路径） [E2E-FLOW-full-business-flow]

| 步骤 | 操作 | 预期结果 |
|---|---|---|
| 1 | 打开 `/upstreams` 页面 | 表格为空 |
| 2 | 点击 "添加上游 LLM"，填写表单（名称 "E2E Flow Upstream"，协议 OpenAI，地址指向 mock-upstream，API Key `sk-e2e-flow`），提交 | 显示 "创建成功"，表格中出现新上游 |
| 3 | 打开 `/instances` 页面 | 表格为空 |
| 4 | 点击 "创建网关实例"，填写名称 "E2E Flow Instance"，选择刚创建的上游和 passthrough 认证模式，提交 | 显示 "创建成功"，表格中出现新实例，含自动生成的 BaseURL |
| 5 | 获取实例的 `pathPrefix`，通过网关代理发送 POST 请求到 `/gateway/:pathPrefix/chat/completions` | 返回 200，mock-upstream 正常响应 |
| 6 | 轮询日志 API，等待 ClickHouse 写入 | 日志 API 返回 `total >= 1` |
| 7 | 打开 `/logs` 页面 | 表格中至少显示 1 条日志记录 |
| 8 | 确认日志内容 | 日志中包含实例名称 "E2E Flow Instance" |

## 4. 关键断言

- [ ] 上游创建后，实例创建时可在下拉框中选到该上游
- [ ] 实例创建后自动生成路由标识（pathPrefix），代理请求可正常访问
- [ ] 代理请求成功后，ClickHouse 日志可查且包含正确的实例名
- [ ] 整个流程中页面状态正确切换（空状态 → 有数据）

## 5. 验收标准

- [ ] 全流程 8 个步骤全部通过
- [ ] 关键断言全部满足
