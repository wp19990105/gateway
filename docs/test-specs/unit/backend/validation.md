# Zod Schema 校验 — 后端单元测试用例

> 日期：2025-06-19
> 关联技术方案：[runtime](../../../tech-specs/proxy/runtime.md)
> 测试工具：vitest

## 1. 被测模块

| 函数 | 所在文件 | 说明 |
|---|---|---|
| `upstreamCreateSchema` | `src/validation.ts` | 创建上游的 Zod schema |
| `upstreamUpdateSchema` | `src/validation.ts` | 更新上游的 Zod schema（所有字段可选） |
| `instanceCreateSchema` | `src/validation.ts` | 创建实例的 Zod schema |
| `instanceUpdateSchema` | `src/validation.ts` | 更新实例的 Zod schema |
| `logQuerySchema` | `src/validation.ts` | 日志查询参数的 Zod schema，含类型转换 |
| `analysisConfigSchema` | `src/validation.ts` | 分析配置的 Zod schema，含 superRefine 规则 |
| `toJsonSchema` | `src/validation.ts` | Zod schema 转 OpenAPI JSON schema |

## 2. 测试用例

### 2.1 upstreamCreateSchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-upstream-create-valid | 合法的 OpenAI 上游 | name/protocol/base_url/api_key 齐全 | success=true |
| UT-BE-VALID-upstream-create-valid-anthropic | 合法的 Anthropic 上游 | protocol=anthropic | success=true |
| UT-BE-VALID-upstream-create-invalid-protocol | 非法协议类型 | protocol=invalid | success=false |
| UT-BE-VALID-upstream-create-empty-name | 名称为空 | name="" | success=false |
| UT-BE-VALID-upstream-create-name-too-long | 名称超长 | name 超过 200 字符 | success=false |
| UT-BE-VALID-upstream-create-missing-fields | 缺少必填字段 | 只传 name | success=false |

### 2.2 upstreamUpdateSchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-upstream-update-partial | 部分字段更新 | {name: "Updated"} | success=true |
| UT-BE-VALID-upstream-update-empty | 空对象（全部可选） | {} | success=true |

### 2.3 instanceCreateSchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-instance-create-valid | 合法的 fixed 模式实例 | auth_mode=fixed | success=true |
| UT-BE-VALID-instance-create-passthrough | 合法的透传模式实例 | auth_mode=passthrough | success=true |
| UT-BE-VALID-instance-create-invalid-auth | 非法认证模式 | auth_mode=invalid | success=false |
| UT-BE-VALID-instance-create-missing-upstream | 缺少 upstream_id | 不传 upstream_id | success=false |
| UT-BE-VALID-instance-create-invalid-upstream-id | 非法的 UUID | upstream_id=not-a-uuid | success=false |
| UT-BE-VALID-instance-create-with-analysis | 带分析配置创建 | analysis_config 合法 | success=true |

### 2.4 instanceUpdateSchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-instance-update-partial | 部分字段更新 | {name: "Updated"} | success=true |
| UT-BE-VALID-instance-update-empty | 空对象 | {} | success=true |

### 2.5 logQuerySchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-log-query-defaults | 字符串参数转数字 | page="1", page_size="20" | 转为 number |
| UT-BE-VALID-log-query-status-code | status_code 字符串转数字 | status_code="502" | 转为 number 502 |

### 2.6 analysisConfigSchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-analysis-disabled | 禁用时不需 sessionHeaderName | enabled=false | success=true |
| UT-BE-VALID-analysis-enabled-no-header | 启用但缺 sessionHeaderName | enabled=true 无 header | success=false |
| UT-BE-VALID-analysis-enabled-with-header | 启用且提供 sessionHeaderName | 两者齐全 | success=true |

### 2.7 toJsonSchema

| 编号 | 场景 | 输入 | 预期 |
|---|---|---|---|
| UT-BE-VALID-to-json-schema | 将 Zod schema 转为 JSON schema | upstreamCreateSchema | 含 type、properties 字段 |

## 3. 验收标准

- [ ] 所有 UT-BE-VALID 用例通过
- [ ] 每个 schema 覆盖成功和至少一种失败路径
