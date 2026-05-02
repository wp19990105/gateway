# 前端页面设计规范

## 技术栈

- React 18 + TypeScript
- Vite 构建
- Ant Design 5.x 组件库
- react-router-dom v6 路由
- Axios 请求库

## UI 规范

- 所有页面使用 Ant Design 的 `Layout` / `Table` / `Form` / `Modal` 组件
- 表格页面统一包含：顶部搜索/过滤栏 + 操作按钮 + 数据表格 + 分页
- 表单弹窗使用 `Modal` + `Form` 组合，提交后自动关闭并刷新列表
- 删除操作必须有确认提示（`Modal.confirm`）
- 加载状态统一用表格的 `loading` 属性和按钮的 `loading` 属性

## 组件设计

- 页面级组件放 `pages/`，可复用组件放 `components/`
- API 调用全部封装在 `services/api.ts`，页面组件不直接写 axios 调用
- 类型定义集中在 `types/index.ts`

## 路由

- `/` — 首页/仪表盘
- `/upstreams` — 上游 LLM 管理
- `/instances` — 网关实例管理
- `/logs` — 请求日志查询

## API 约定

- baseURL 使用 `/api/admin`
- 请求/响应类型在调用处显式标注，利用 TypeScript 泛型
- 错误处理由 axios 拦截器统一完成，页面组件只需处理正常流程
