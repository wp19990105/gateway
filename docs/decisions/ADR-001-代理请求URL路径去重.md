# ADR-001: 代理请求 URL 路径去重

> 状态：已采纳
> 日期：2025-06-12

## 1. 上下文

网关代理路由为 `/gateway/{pathPrefix}/*`，`*` 部分作为 `remainingPath` 转发到上游。

上游的 `baseUrl` 可能包含路径部分（如 `https://api.openai.com/v1`），而客户端请求也会携带相同的 API 版本路径（如 `/gateway/foo/v1/chat/completions`），如：cherry studio就默认在API地址后追加V1（在地址没有v1的情况下）。若直接将二者拼接，会在目标 URL 中出现路径重叠：

```
baseUrl + remainingPath
→ https://api.openai.com/v1 + /v1/chat/completions
→ https://api.openai.com/v1/v1/chat/completions  ← 重复 v1
```

现有方案无法处理这种情况，所有测试用例的 `baseUrl` 均不含路径部分，问题未被发现。

## 2. 决策

将 `baseUrl` 解析为 `origin`（协议 + 主机）和 `basePath`（路径部分），与 `remainingPath` 拼接时自动去重：

1. 使用 `new URL(baseUrl)` 解析出 `origin` 和 `pathname`
2. `pathname` 去掉末尾 `/` 作为 `basePath`
3. 若 `remainingPath` 以 `basePath`（去掉前导 `/`）开头，视为重复，从 `remainingPath` 中去除重叠部分
4. 最终 URL = `origin + basePath + remainingPath`

**去重规则仅在 `basePath` 与 `remainingPath` 前缀匹配时触发**，不同版本路径（如 `basePath=/v1`，`remainingPath=v2/models`）不触发去重，保留完整拼接结果。

## 3. 后果

**正面：**
- `baseUrl` 无论是否含路径均可正常工作，用户无需关心去重细节
- 支持上游使用不同 API 版本路径（如 `/v2`）与请求版本路径不同时的完整拼接
- 现有所有测试用例保持不变，向后兼容

**负面：**
- URL 构造逻辑略微复杂，增加了一定的理解成本
- 若上游 `baseUrl` 路径与请求路径存在有意的语义重叠（非版本路径），去重行为可能导致非预期结果，但此类场景极为罕见


