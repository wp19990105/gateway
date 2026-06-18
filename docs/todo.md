# TODO

## AI 整理后的任务

| ID | 分类 | 优先级 | 描述 | 关联文件/模块 | 日期 | 状态 |
|---|---|---|---|---|---|---|
| TD-001 | 文档整理 | — | log-audit.md 章节"3.4.4 协议支持"疑似有问题 | docs/requirements/observability/log-audit.md | 2026-06-16 | 待处理 |
| TD-004 | 文档整理 | — | 长期打磨三个架构文档的结构（product-overview.md, tech-overview.md, test-architecture.md） | docs/architecture/ | 2026-06-16 | 待处理 |
| TD-006 | Bug 修复 | — | — | — | — | — |
| TD-007 | 需求开发 | — | — | — | — | — |
| TD-008 | 技术债务 | — | — | — | — | — |
| TD-009 | 其他 | — | — | — | — | — |
| TD-010 | Skill 完善 | — | Skill 模板需要打磨、缺少修复 bug 后更新文档的 skill | .claude/skills/ | 2026-06-16 | 待处理 |

---

## 临时想法与反馈

> 用户手动记录区，随时补充。

- docs/test-specs/api/proxy/proxy-gateway.md这个文档没有记录测试用的请求头、请求体内容
- spec类的需求、技术方案、测试方案似乎可以合在一起
- 检查e2e测试方案和代码的一致性
- e2e增加人工查看执行过程，确认是否存在问题
- 测试方案架构检查、目前自动测试重复问题
- 通过vnc方案看到e2e执行过程的决策需要再斟酌下
- 目前dockerfile划分存在重复，修改一处需要修改多个dockerfile(类似问题在文档维护上应该也有)
- 整理下目前用到的基础构建镜像，统一推送到阿里云镜像仓库