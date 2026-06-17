# 测试方案与代码实现差异分析报告

> 日期：2026-06-17（已核查并修复）

## 一、总体概况

| 维度 | 修复前 | 修复后 |
|---|---|---|
| 测试方案文档 | 9 个（5 E2E + 4 API） | 9 个 |
| 方案定义用例总数 | 77 个 | 78 个（+ TC-I-update-not-found 补入 spec） |
| 覆盖率 | 91% (70/77) | 99% (77/78) |
| 低于阈值模块 | 3 个 (instance-api 67%, e2e-instance 83%, e2e-log 80%) | 0 个 |
| 覆盖率工具 | `tools/check-test-coverage.mjs` + `manifest.json` | 同 |

---

## 二、逐模块差异详情（修复后）

### 2.1 API — 上游管理 (`admin-upstreams.md`)

**11/11 全覆盖 ✅** — 无差异

> 修复：`TC-U-create-invalid-protocol` 补充了 backend 单测。

### 2.2 API — 实例管理 (`admin-instances.md`)

**13/13 全覆盖 ✅** — 无差异

> 修复内容：
> - 新增 `TC-I-create-passthrough-mode` backend + E2E 测试
> - 新增 `TC-I-delete-not-found` backend + E2E 测试
> - 新增 `TC-I-update-not-found` backend 测试，并补入 spec 文档
> - 新增 `TC-I-create-validation-missing-upstream`、`TC-I-create-validation-auth-mode`：通过在已有测试上加标签复用覆盖（Section 3 和 Section 4 用例等价）

### 2.3 API — 代理转发 (`proxy-gateway.md`)

**12/13 覆盖，1 个遗留**

| 缺失用例 | 说明 |
|---|---|
| **TC-P-timeout** | 超时处理 — 需要 mock 上游延迟超过超时阈值的基础设施支持，暂未实现 |

> 修复：`TC-P-body-nested-forward` 补充了 backend 单测（利用 nock body 匹配）。

### 2.4 API — 日志查询 (`log-audit.md`)

**14/14 全覆盖 ✅** — 无差异

### 2.5 E2E UI — 上游管理 (`upstream-management.md`)

**6/6 全覆盖 ✅** — 无差异

### 2.6 E2E UI — 实例管理 (`instance-management.md`)

**6/6 全覆盖 ✅** — 无差异

> 修复：补充 `E2E-INST-form-validation`（创建时不选上游直接提交）。

### 2.7 E2E UI — 日志审计 (`log-audit.md`)

**5/5 全覆盖 ✅** — 无差异

> 修复：补充 `E2E-LOG-empty-state`（无日志时验证空状态占位）。

### 2.8 E2E — 代理转发 (`proxy-forwarding.md`)

**9/9 全覆盖 ✅** — 无差异

### 2.9 E2E — 完整业务流程 (`full-business-flow.md`)

**1/1 全覆盖 ✅** — 无差异

---

## 三、修复清单

| 文件 | 变更内容 |
|---|---|
| `backend/__tests__/routes/admin.test.ts` | +TC-U-create-invalid-protocol, +TC-I-create-passthrough-mode, +TC-I-create-missing-upstream-id, +TC-I-update-not-found, +TC-I-delete-not-found, +validation 标签 |
| `backend/__tests__/routes/proxy.test.ts` | +TC-P-body-nested-forward |
| `e2e/tests/api/admin-instances.spec.ts` | +TC-I-create-passthrough-mode, +TC-I-delete-not-found, +validation 标签 |
| `e2e/tests/ui/instance-page.spec.ts` | +E2E-INST-form-validation |
| `e2e/tests/ui/log-page.spec.ts` | +E2E-LOG-empty-state |
| `docs/test-specs/api/proxy/admin-instances.md` | +TC-I-update-not-found 用例定义 |

---

## 四、已知遗留

1. **TC-P-timeout（超时处理）**：需要在 mock upstream 或 nock 中模拟延迟超过超时阈值，涉及 proxy 超时配置和特殊测试基础设施，建议单独处理。
2. **`index.test.ts` 无对应方案**：`backend/__tests__/index.test.ts` 中的 health check 测试没有在 test-specs 中定义，可作为基础设施测试不纳入 spec。

---

## 五、原文档错误订正

| 原描述 | 错误 | 实际 |
|---|---|---|
| TC-I-delete-not-found: ✅✅ 已覆盖 | 误报 | 修复前实际完全缺失，两端均无 |
| TC-I-update-not-found: spec 中存在且 backend 缺失 | spec 中不存在 | E2E 已实现但 spec 未定义，已补入 spec + backend |
| TC-I-create-validation-missing-upstream / auth-mode 为独立缺失 | 与 Section 3 用例重复 | 在已有测试上加标签即可复用覆盖 |
