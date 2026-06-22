---
name: feature
description: 编写或修改 Feature 设计文档（含需求+技术方案+测试方案）。当用户提出跨子系统新功能、需要进行需求/方案/测试通盘设计时自动加载。
---

# Feature 设计文档管理

遵循 `docs/docs-guide.md` 中的文档结构维护原则。

## 项目文档体系

- `docs/docs-guide.md`：文档入口，包含模块划分和文档索引
- `docs/features/`：Feature 设计文档目录（设计阶段使用，上线前合回后删除）
  - 一个 feature 一个文件，包含需求（WHAT/WHY）、技术方案（HOW）、测试方案（怎么验证）
- `docs/requirements/<subsystem>/`：子系统需求文档（长期维护）
- `docs/tech-specs/<subsystem>/`：子系统技术方案（长期维护）
- `docs/test-specs/<subsystem>/`：测试方案（长期维护）

> **强制规则：** 每次创建/修改/删除 Feature 文档后，必须同步更新 `docs/docs-guide.md` 的对应索引表。此步骤不可跳过，是文档变更的组成部分。

## 流程

### 1. 分析用户指令

确认用户意图属于哪种场景：

- **设计阶段，提出新功能** → 执行 2. 新建 Feature 设计文档
- **设计阶段，补充或修改已有 Feature 文档** → 执行 3. 修改 Feature 设计文档
- **开发完成，上线前合回** → 执行 4. 合回 Feature 文档到子系统

### 2. 新建 Feature 设计文档

#### 2.1 澄清需求

落笔前，先与用户把需求讨论清楚：

1. 要解决什么问题、为什么现在做
2. 核心功能有哪些
3. 涉及哪些子系统，各自变更要点是什么
4. 范围边界：明确不做什么
5. 技术实现有无约束或偏好
6. 测试验证的重点方向

讨论清楚后再进入文档编写。

#### 2.2 编写 Feature 文档

1. 从 `templates/feature-design.md` 拷贝模板结构，按模板引导填写
2. **影响范围表格**是关键字段，列出所有涉及的子系统和变更要点，是合回时的 checklist
3. 详细需求按子系统或功能点拆分，以清晰为准
4. 技术方案聚焦设计决策和"为什么选这个"
5. 测试方案覆盖 API 测试用例和 E2E 场景
6. 文档路径：`docs/features/<功能名-kebab-case>.md`
7. 在 `docs/docs-guide.md` 的 Feature 设计文档索引表中添加条目

#### 2.3 设计评审考虑点

编写完成后，检查以下方面是否完整：
- 需求是否覆盖所有核心场景
- 技术方案是否有明显风险或遗漏
- 测试方案是否覆盖正常路径和关键异常路径

### 3. 修改 Feature 设计文档

1. 读取已有的 Feature 文档完整内容
2. 根据用户反馈补充或修改需求、技术方案、测试方案等章节
3. 同步更新日期
4. 如果影响范围发生变化（新增或移除子系统），更新影响范围表格
5. 修改后同步更新 `docs/docs-guide.md` 中的索引描述（如有需要）

注意：此时功能尚未开发完成，修改的是临时 Feature 文档，不是子系统文档。

### 4. 合回 Feature 文档到子系统

适用场景：功能开发完成，上线前将 Feature 文档中的内容拆分合入各子系统文档。

#### 4.1 读取 Feature 文档

读取 `docs/features/<功能名>.md`，确认其影响范围表格和各章节内容。

#### 4.2 逐子系统拆分合回

按影响范围表格逐项处理：

1. **需求合回**（到 `requirements/<subsystem>/`）：
   - **已存在的子系统**：读取对应的子系统需求文档，将 Feature 文档中的需求内容合入。同步更新日期。
   - **全新的子系统**：创建子系统目录，从 `requirement` skill 的模板（`templates/overview-requirement.md` 或 `templates/detailed-requirement.md`）创建新文档。

2. **技术方案合回**（到 `tech-specs/<subsystem>/`）：
   - **已存在的子系统**：读取对应的子系统方案文档，将 Feature 文档中的方案内容合入。同步更新日期。
   - **全新的子系统**：从 `tech-specs` skill 的模板（`templates/subsystem.md`）创建新文档。

3. **测试方案合回**（到 `test-specs/` 相关目录）：
   - **API 测试用例**：合入 `test-specs/api/<subsystem>/` 对应文档（从 `test-specs` skill 的 `templates/api-test-case.md`）
   - **E2E 场景**：合入 `test-specs/e2e/` 对应文档（从 `test-specs` skill 的 `templates/e2e-scenario.md`）
   - **前端/后端单元测试**：合入对应的 `test-specs/frontend/` 或 `test-specs/unit/backend/`
   - **全新的测试文档**：从对应的测试模板创建。

#### 4.3 更新 docs-guide.md 索引

1. 新增或修改的子系统文档，在 `docs/docs-guide.md` 索引表中添加/更新条目
2. 移除 Feature 文档在 `docs/docs-guide.md` 中的索引条目

#### 4.4 删除 Feature 文档

合回完成后，删除 `docs/features/<功能名>.md`。

#### 4.5 提交 git

合回和删除完成后，提示用户提交 git commit，commit message 格式建议：

```
feat: 合回 <功能名> 设计文档到子系统
```

### 5. 报告

简要报告变更的文件路径和是否更新了 docs-guide.md 索引。

## 注意事项

- Feature 文档是临时文件，合回后必须删除，git 历史即为归档
- 需求聚焦 WHAT 和 WHY，不写实现细节
- 技术方案聚焦设计决策的"为什么选这个"，不是罗列代码结构
- 测试方案聚焦 WHAT 怎么测，覆盖正常路径、异常路径和边界情况
- 影响范围表格是合回时的 checklist，务必准确完整
- **绘图规范**：文档中的架构图、流程图、时序图等优先使用 Mermaid 语法
