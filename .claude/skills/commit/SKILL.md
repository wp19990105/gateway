---
name: commit
description: 代码变更完成后，自动检查 CLAUDE.md 和 .gitignore 是否需要更新，然后生成 commit message 并提交到本地仓库。该skill仅支持手动触发。
disable-model-invocation: true
---

# Commit Skill

代码变更完成后的自动化收尾流程：检查文档和忽略规则是否需要更新，然后提交。

## 流程

按顺序执行以下步骤：

### 1. 查看变更

```bash
git status
git diff --stat
```

如果没有任何变更（nothing to commit），直接告知用户并结束。

### 2. 检查 CLAUDE.md 是否需要更新

阅读 `CLAUDE.md`，对比当前变更，判断是否需要更新。以下情况需要更新：

- **新增或删除源文件**：后端 `backend/src/` 或前端 `frontend/src/` 下的文件有增减，需要更新文件职责表
- **新增命令或脚本**：`package.json` 中新增了 `scripts`，需要更新常用命令
- **架构变化**：路由、数据流、组件关系有变化，需要更新架构说明
- **新增重要注意事项**：发现了新的约束或陷阱，需要添加到重要注意事项

如果 `CLAUDE.md` 不需要更新，简要说明原因（例如"本次变更仅修改了 README.md，不影响 CLAUDE.md 的内容"）。

### 3. 检查 .gitignore 是否需要更新

运行以下命令检查是否有应被忽略但未被忽略的文件：

```bash
git ls-files --others --exclude-standard
```

检查这些未跟踪文件是否属于应被忽略的类型：
- 构建产物（`dist/`、`*.js.map`、`build/`）
- 缓存文件（`.cache/`、`*.tsbuildinfo`）
- 日志文件（`*.log`）
- 编辑器临时文件（`.idea/`、`*.swp`、`*.swo`）
- 系统文件（`.DS_Store`、`Thumbs.db`）
- 环境文件（`.env`，除非是 `.env.example`）

如果发现应被忽略的文件，将其模式添加到 `.gitignore`。

如果 `.gitignore` 不需要更新，简要说明原因。

### 4. 生成 Commit Message 并提交

根据变更内容生成合适的 commit message，遵循规范：
- 使用中文
- 格式：`类型: 简短描述`
- 类型包括：`feat`（新功能）、`fix`（修复）、`refactor`（重构）、`chore`（杂项）、`docs`（文档）、`style`（样式）
- 描述变更的"为什么"而非"是什么"

生成 commit message 后，执行提交：

```bash
git add <具体文件>
git commit -m "<commit message>"
```

**注意**：只添加相关文件，不要使用 `git add -A` 或 `git add .`。绝不跳过 hooks。

提交后运行 `git status` 确认提交成功。

### 5. 报告

简要报告：
- CLAUDE.md 是否更新及原因
- .gitignore 是否更新及原因
- commit message 和提交的文件列表
