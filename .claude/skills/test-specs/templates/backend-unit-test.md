<!--
  模板使用说明：
  - 后端单元测试文档，按纯函数/模块组织，描述后端纯逻辑的单元测试验证点
  - 聚焦 WHAT 怎么测（输入组合、边界值、异常输入），不写实现细节
  - 标题用中文，日期填当天，关联技术方案链接到对应的技术方案文档
  - 用例编号使用描述性标签，格式：UT-BE-<模块前缀>-<描述性slug>
    - 模块前缀：TIMELINE=timeline.ts, VALID=validation.ts, PROXY=proxy 纯函数, ADMIN=admin 纯函数, CONFIG=config.ts, CLICK=clickhouse 纯函数
    - slug 用 kebab-case 描述测试场景，如 valid-input、empty-body、invalid-protocol、reconstruct-stream
    - 示例：UT-BE-TIMELINE-parse-openai、UT-BE-VALID-upstream-create、UT-BE-PROXY-auth-fixed-openai
-->
# [模块名称] — 后端单元测试用例

> 日期：YYYY-MM-DD
> 关联技术方案：[链接到技术方案文档]
> 测试工具：vitest

## 1. 被测函数

<!-- 被测纯函数的路径、导出名和职责描述。 -->

| 函数 | 所在文件 | 说明 |
|---|---|---|
| `functionName` | `src/xxx.ts` | 函数的职责描述 |

## 2. 测试用例

<!--
  按被测函数分组。
  每个用例用表格描述：编号、场景、输入、预期输出/行为。
-->

### 2.1 \<functionName\>

| 编号 | 场景 | 输入 | 预期输出 |
|---|---|---|---|
| UT-BE-XXX-valid-input | 正常输入 | 有效参数 | 正确返回值 |
| UT-BE-XXX-empty-input | 空输入 | 空字符串/空对象 | 返回空值或默认值 |
| UT-BE-XXX-invalid-input | 异常输入 | 无效/畸形参数 | 安全降级，不抛异常 |

## 3. 验收标准

- [ ] 所有 UT-BE-XXX 用例通过
- [ ] 正常路径、边界、异常输入均有覆盖
