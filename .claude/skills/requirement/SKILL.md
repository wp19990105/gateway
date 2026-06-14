---
name: requirement
description: 编写或修改需求文档。遵循项目 docs/REAME.md 目录的模块结构和要求，创建或编辑需求方案文档。
disable-model-invocation: true
---

# 需求文档管理

遵循 `docs/README.md`中的 文档结构维护原则，按照项目 `docs/requirements/` 的模块结构,参考模板[overview-requirement](templates/overview-requirement.md) 、[detailed-requirement](templates/detailed-requirement.md) ，编写或修改需求文档。

## 项目文档体系

- `docs/README.md`：文档入口，包含模块划分和文档索引
- `docs/requirements/`：需求文档目录，按照模块划分子目录 


## 流程

### 1. 分析用户指令

确认涉及哪些模块，需要新建还是修改哪些文档。对需要修改的文档，先读取其完整内容。

- 有需要新建的文档 → 执行 2.新建需求文档
- 有需要修改的文档 → 执行 3.修改现有需求文档
- 两者可同时存在，分别处理

### 2. 新建需求文档

#### 2.1 澄清需求

落笔前，先与用户把需求讨论清楚：

1. 根据用户指令判断是 **概要文档**（描述整体模块的 WHAT/WHY）还是 **详细文档**（描述子功能的交互细节）。无法判断时再向用户确认。
2. 如果需求描述不够清晰，引导用户明确：
   - 要解决什么问题、为什么现在做
   - 核心功能有哪些
   - 范围边界：明确不做什么
3. 讨论清楚后再进入文档编写

#### 2.2 编写概要文档

1. 从 `templates/overview-requirement.md` 拷贝模板结构，按模板引导填写
2. 按 `docs/README.md` 的命名约定和目录结构放置文档
3. 更新 `docs/README.md` 索引表，添加概要文档条目

#### 2.3 编写详细文档

1. 从 `templates/detailed-requirement.md` 拷贝模板结构，按模板引导填写
2. 按 `docs/README.md` 的命名约定和目录结构放置文档
3. 更新 `docs/README.md` 索引表，在概要文档下方添加缩进子条目

### 3. 修改现有需求文档

1. 读取目标文档完整内容，根据用户描述定位需要变更的章节
2. 修改后同步更新日期
3. 检查关联文档是否需要同步更新：README 索引描述、概要/详细文档之间的范围描述和链接

### 4. 报告

简要报告变更的文件路径和是否更新了 README 索引。

## 注意事项

- 需求文档聚焦 WHAT 和 WHY，不要写实现细节（HOW 留给架构文档和方案设计文档）
- 即便是从代码或技术设计文档反向提炼更新需求，也要用用户语言重新表述，确保需求文档对非技术读者友好
