# 测试方案与代码实现差异分析报告

> 日期：2026-06-17

## 一、总体概况

| 维度 | 数据 |
|---|---|
| 测试方案文档 | 9 个（5 E2E + 4 API） |
| 方案定义用例总数 | ~75 个（含 TC-* + E2E-* + 边界用例） |
| 实际测试文件 | 11 个（3 backend 单测 + 3 frontend 单测 + 5 E2E） |
| 覆盖率工具 | `tools/check-test-coverage.mjs` + `manifest.json` |

---

## 二、逐模块差异详情

### 2.1 API — 上游管理 (`admin-upstreams.md`)

**方案定义**: TC-U-create-upstream ~ TC-U-delete-not-found + TC-U-create-validation-missing-name ~ TC-U-create-validation-protocol (共 13 个)

| 用例 | backend 单测 | E2E 覆盖 | 状态 |
|---|---|---|---|
| TC-U-create-upstream (正常创建) | ✅ | ✅ | 已覆盖 |
| TC-U-create-empty-fields (缺少字段) | ✅ | ✅ | 已覆盖 |
| **TC-U-create-invalid-protocol (无效协议)** | **❌** | ✅ | **backend 缺失** |
| TC-U-list-empty ~ TC-U-delete-not-found (CRUD) | ✅ | ✅ | 已覆盖 |
| TC-U-create-validation-protocol (无效协议) | ✅ | ✅ | 已覆盖 |


---

### 2.2 API — 实例管理 (`admin-instances.md`)

**方案定义**: TC-I-create-fixed-mode ~ TC-I-delete-not-found + TC-I-create-validation-missing-upstream ~ TC-I-create-validation-auth-mode (共 13 个)

| 用例 | backend 单测 | E2E 覆盖 | 状态 |
|---|---|---|---|
| TC-I-create-fixed-mode (fixed 创建) | ✅ | ✅ | 已覆盖 |
| **TC-I-create-passthrough-mode (passthrough 创建)** | **❌** | **❌** | **两端均缺失** |
| TC-I-create-invalid-auth-mode (无效 auth_mode) | ✅ | ✅ | 已覆盖 |
| **TC-I-create-missing-upstream-id (缺少 upstream_id)** | **❌** | ✅ | **backend 缺失** |
| TC-I-list-empty ~ TC-I-update-name (查询/更新) | ✅ | ✅ | 已覆盖 |
| **TC-I-update-not-found (更新 404)** | **❌** | ✅ | **backend 缺失** |
| TC-I-delete-by-id (删除) | ✅ | ✅ | 已覆盖 |



---

### 2.3 API — 代理转发 (`proxy-gateway.md`)


| 用例 | backend 单测 | E2E 覆盖 | 状态 |
|---|---|---|---|
| TC-P-concurrent-requests (并发) | ✅ | ❌ | **E2E 缺失** |
| **TC-P-body-nested-forward (嵌套 JSON)** | **❌** | ✅ | **backend 缺失** |
| **TC-P-timeout (超时处理)** | **❌** | **❌** | **两端均缺失** |
| TC-P-auth-fixed-anthropic (Anthropic fixed) | ✅ | ❌ | **E2E 缺失** |


---

### 2.4 API — 日志查询 (`log-audit.md`)

**方案定义**: TC-L-list-empty ~ TC-L-response-no-large-fields + TC-L-pagination-large-page ~ TC-L-pagination-exceed-page-size (共 17 个)

| 用例组 | backend 单测 | E2E 覆盖 | 状态 |
|---|---|---|---|



---

### 2.5 E2E UI — 上游管理 (`upstream-management.md`)

**6/6 全覆盖 ✅** — 无差异

---

### 2.6 E2E UI — 实例管理 (`instance-management.md`)

**方案定义 6 个场景，实际覆盖 5 个**：

| 缺失用例 | 说明 |
|---|---|
| **E2E-INST-form-validation** | 表单校验 — 创建时不选上游直接提交，验证 400 错误 |

这个用例在 E2E API 层有 `TC-I-create-missing-upstream-id` 覆盖，但 UI 层没有对应的交互测试。

---

### 2.7 E2E UI — 日志审计 (`log-audit.md`)

**方案定义 5 个场景，实际覆盖 4 个**：

| 缺失用例 | 说明 |
|---|---|
| **E2E-LOG-empty-state** | 空状态 — 无日志时表格为空，显示空状态占位 |

---

### 2.8 E2E — 代理转发 (`proxy-forwarding.md`)

**9/9 全覆盖 ✅** — 与 E2E API proxy 测试高度重合，无差异

---

### 2.9 E2E — 完整业务流程 (`full-business-flow.md`)

**1/1 全覆盖 ✅** — 无差异

---

## 三、Frontend 单元测试

`frontend/__tests__/` 下有 3 个测试文件，但 **`docs/test-specs/` 中没有对应的前端单元测试方案文档**。

现有前端单测覆盖内容：
- `UpstreamPage.test.tsx` (4 tests): 按钮渲染、表格数据、弹窗打开、API 失败
- `InstancePage.test.tsx` (3 tests): 按钮渲染、表格数据、弹窗打开、API 失败
- `LogPage.test.tsx` (3 tests): 日期选择器、日志数据、API 失败

这些测试偏基础 UI 渲染验证，与 E2E 方案中的 UI 场景存在部分重叠但不完全一致。

---

## 五、方案本身的问题


3. **前端单测方案缺失**：`docs/test-specs/` 中没有针对前端单元测试的方案文档，`manifest.json` 也只注册了 API 和 E2E 测试目录。

4. **`index.test.ts` 无对应方案**：`backend/__tests__/index.test.ts` 中的 health check 测试没有在 test-specs 中定义。

---

## 六、建议

1. **补齐高优先级缺失用例**：优先在 backend 单测中补上 `TC-U-create-invalid-protocol`、`TC-I-create-passthrough-mode`、`TC-I-delete-not-found`、`TC-P-timeout`
2. **E2E 补空状态测试**：`E2E-LOG-empty-state`（日志空状态）实现简单但覆盖了重要的 UI 状态
3. **决定边界用例策略**：`TC-L-pagination-large-page ~ TC-L-pagination-exceed-page-size`（日志边界）属于低概率场景，可决策是否需要在方案中去掉或标记为可选
4. **同步方案与实现**：如果超时功能（TC-P-timeout）尚未实现，应从方案中移除或标注为 "待实现"
5. **建立前端单测方案**：如果前端单测需要被方案覆盖，需在 `docs/test-specs/` 下创建对应的前端单测方案文档
