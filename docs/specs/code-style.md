# 代码风格规范

## TypeScript

- 前后端 `tsconfig.json` 均启用 `strict: true`
- 前端 `noEmit: true`（Vite 编译），后端 `noEmit: true`（tsx 运行）
- 优先使用 `interface` 定义对象类型，`type` 用于联合类型和工具类型
- 避免 `any`，必要时用 `unknown` + 类型守卫

## 命名约定

- 文件名：kebab-case（`admin-routes.ts`、`log-page.tsx`）
- 函数/变量：camelCase
- 类型/接口：PascalCase
- 常量：UPPER_SNAKE_CASE

## 文件组织

- 每个文件只导出一个主要功能（路由、组件、工具函数）
- 类型定义集中放在 `types/`，不散落在业务代码中
- 工具函数放 `utils/`，不要和业务逻辑混在一起

## 错误处理

- API 路由统一 try-catch，返回标准化的错误响应格式
- 前端 axios 拦截器统一处理网络错误和业务错误码
- 不要在内部代码中使用 `console.log` 作为日志手段

## 注释

- 注释解释 WHY，代码本身解释 WHAT
- 不要写多行 docstring 块或冗余的 JSDoc
- 临时代码用 `// TODO:` 标记

## Git

- 提交前确保不包含 `.env`、`node_modules/`、构建产物
- Commit message 简洁描述变更原因，不罗列文件清单
