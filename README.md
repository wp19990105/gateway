# LLM 网关系统

反向代理网关，在客户端和上游 LLM 提供商（OpenAI 兼容、Anthropic 兼容）之间转发请求，所有流量记录到 ClickHouse。

## 面向部署人员

### 快速启动

```bash
cp .env.example .env       # 按需修改密码
docker compose up -d        # 启动所有服务
```

访问 `http://localhost` 打开管理界面。

### 服务端口

| 服务 | 端口 | 说明 |
|------|------|------|
| Nginx | 80 | 前端静态文件 + `/api/*`、`/gateway/*` 反向代理 |
| Backend | 8000 | Fastify API 服务 |
| Frontend | 3000 | React 开发服务器（仅本地开发） |
| PostgreSQL | 5432 | 运营数据 |
| ClickHouse | 8123 | 请求日志 |

### 环境变量

所有配置通过 `.env` 文件设置，复制 `.env.example` 后按需修改。

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `POSTGRES_HOST` | `postgres` | PostgreSQL 主机 |
| `POSTGRES_PORT` | `5432` | PostgreSQL 端口 |
| `POSTGRES_DB` | `llmgateway` | PostgreSQL 数据库名 |
| `POSTGRES_USER` | `llmgateway` | PostgreSQL 用户名 |
| `POSTGRES_PASSWORD` | `123456` | PostgreSQL 密码 |
| `CLICKHOUSE_HOST` | `clickhouse` | ClickHouse 主机 |
| `CLICKHOUSE_PORT` | `8123` | ClickHouse HTTP 端口 |
| `CLICKHOUSE_DB` | `default` | ClickHouse 数据库名 |
| `CLICKHOUSE_USER` | `default` | ClickHouse 用户名 |
| `CLICKHOUSE_PASSWORD` | `123456` | ClickHouse 密码 |
| `GATEWAY_BASE_PATH` | `/gateway` | 代理路由前缀 |
| `UPSTREAM_TIMEOUT_MS` | `240000` | 上游请求超时（毫秒） |

### 测试环境

```bash
# 单元测试数据库
docker compose -f docker-compose.test.yml up -d

# E2E 全栈测试
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright
```

## 面向开发人员

### 技术栈

TypeScript（strict 模式） + Fastify 5 + React 19 + Ant Design 6 + Drizzle ORM + PostgreSQL 16 + ClickHouse

### 本地开发

```bash
# 后端（端口 8000，tsx watch 热重载）
cd backend && pnpm install && pnpm run dev

# 前端（端口 3000，Vite 开发服务器，自动代理 /api 和 /gateway 到 localhost:8000）
cd frontend && pnpm install && pnpm run dev

# 测试
cd backend && pnpm run test        # 后端单元测试
cd frontend && pnpm run test       # 前端单元测试

# 代码检查
cd backend && pnpm run lint && pnpm run format
cd frontend && pnpm run lint && pnpm run format
```

### 项目文档（docs/）

项目按 **需求 → 技术方案 → 测试方案 → 架构 → 决策** 五层组织文档，完整索引见 [docs/docs-guide.md](docs/docs-guide.md)。

#### 从哪开始读

| 你的角色 | 阅读路线 |
|---|---|
| 🆕 刚加入项目 | [产品需求总览](docs/requirements/overview.md)（理解做什么）→ [技术架构总览](docs/architecture/tech-overview.md)（理解怎么做） |
| 🖥️ 后端开发者 | [技术架构总览](docs/architecture/tech-overview.md) → `docs/tech-specs/proxy/runtime.md` + `docs/tech-specs/observability/` |
| 🎨 前端开发者 | [前端架构](docs/architecture/frontend-architecture.md) → [UI 设计规范](docs/architecture/ui-design-spec.md) → `docs/requirements/proxy/` + `docs/requirements/observability/` |
| 🧪 测试开发者 | [测试架构总览](docs/architecture/test-architecture.md) → `docs/test-specs/` 对应场景 |
| 📦 部署/运维 | [部署拓扑](docs/architecture/deployment.md) → [数据模型](docs/architecture/data-model.md) |

#### 按任务快速定位

| 要做什么 | 读什么 |
|----------|--------|
| 修改代理路由、认证、转发逻辑 | `docs/requirements/proxy/` + `docs/tech-specs/proxy/` |
| 修改日志查询、timeline、分析页面 | `docs/requirements/observability/` + `docs/tech-specs/observability/` |
| 编写 E2E 测试 | `docs/test-specs/e2e/` |
| 编写 API 测试 | `docs/test-specs/api/` |
| 理解整体架构、数据模型、部署 | `docs/architecture/` |
| 了解历史决策 | `docs/decisions/` |

API 接口文档由 Swagger 自动生成，启动后端后访问 `http://localhost/api/docs`。

## AI 辅助开发

本项目使用 Claude Code 辅助开发。核心思路：**人负责管控文档（需求、方案、测试），AI 根据文档生成代码。**

### 工作流程

1. **人编写/调整文档** — 在 `docs/` 中描述需求和方案，确保文档内容与预期一致
2. **AI 根据文档开发** — Claude 读取文档，按需求和方案实现代码
3. **人验证结果** — 检查代码是否与文档描述一致，不一致则调整文档后重新生成

### Skills

`.claude/skills/` 中提供了 5 个 skill 用于快速起草和调整文档：

| Skill | 用途 |
|-------|------|
| `feature` | 跨子系统新功能完整设计（需求+方案+测试合为一个文件） |
| `requirement` | 起草/修改子系统需求文档 |
| `tech-specs` | 起草/修改子系统技术方案 |
| `test-specs` | 起草/修改子系统测试方案（API、E2E、前端、后端） |
| `adr` | 起草技术决策记录（ADR） |

调整代码时，先更新对应文档，再让 AI 根据文档重新生成，确保文档始终是代码的真实描述。

### 文档驱动维护理念

**Skill 是文档维护的主要入口，人工直接编辑为辅。**

- **单一事实来源：** 文档结构原则（五层模型、命名约定、目录组织等）只在 `docs/docs-guide.md` 中定义，各 skill 通过引用获取，不在多处重复。
- **Skill 是操作界面：** 创建、修改、合回文档统一通过对应 skill 完成，确保操作符合项目约定的命名和结构规范。

### 设计阶段与子系统阶段的分层理念

**Feature 设计阶段（临时）**：跨子系统的新功能在 `docs/features/` 中用一个文件管理，需求（做什么）、技术方案（怎么做）、测试方案（怎么验证）合在一起。原因是设计阶段三者紧密耦合、迭代频繁，分开维护的同步成本远高于合并带来的好处。

**子系统阶段（长期）**：功能开发完成上线前，feature 文档合回（merge-back）到 `docs/requirements/<子系统>/`、`docs/tech-specs/<子系统>/`、`docs/test-specs/<子系统>/`，恢复到分开的状态。原因是子系统文档面向不同读者（产品看需求、开发看方案、QA 看测试），分开更清晰。

**关键规则**：feature 文档是临时的，合回后必须删除，git 历史即为归档。不会出现"设计文档散落在多个临时目录"的问题。
