# 前端UI设计规范

本规范基于 **Ant Design **6.0及以上版本组件库和 Design Token 系统编写，为前端页面开发提供统一的视觉语言和交互标准。内容聚焦于亮色主题的 Token 配置和组件使用规范，可直接用于指导生成主题配置文件。


## 1. 设计原则

| 原则           | 说明                                                         |
| -------------- | ------------------------------------------------------------ |
| **自然交互**   | 界面布局、色彩、动效应符合用户认知规律，降低学习成本         |
| **确定性**     | 相同功能组件在不同页面行为一致，交互反馈符合用户预期；使用统一的组件库和规范减少设计/开发的协作熵 |
| **高效专业**   | 面向企业级场景，数据密集型页面（如表格、日志、分析面板）支持快速筛选、批量操作、一键导出 |
| **克制准确**   | 避免过度装饰；使用精确的数值、状态标签、颜色编码提升信息识别效率 |
| **语义化优先** | 优先使用 Ant Design v6 的 `classNames` 和 `styles` 语义属性进行样式定制，避免直接覆盖内部 DOM 结构和类名 |


## 2. 主题定制规范

所有视觉样式基于 Ant Design 6.0 的 Design Token 系统进行定制。通过 ConfigProvider 注入统一主题配置，无需使用 零运行时模式

### 2.1 Token 架构层次

| Token 层级          | 说明                                     | 示例                                                   |
| ------------------- | ---------------------------------------- | ------------------------------------------------------ |
| **Seed Token**      | 基础变量，是所有样式的衍生原点           | `colorPrimary`、`fontSize`、`borderRadius`、`sizeUnit` |
| **Map Token**       | 由 Seed Token 通过算法自动衍生的梯度变量 | `colorPrimaryBg`、`controlHeight`、`marginLG`          |
| **Alias Token**     | 语义化别名，供组件直接使用的最终变量     | `colorText`、`colorBgContainer`                        |
| **Component Token** | 组件级私有 Token，仅影响特定组件         | `Button` 的 `colorPrimary` 覆盖                        |

### 2.2 主题配置示例

```tsx
// theme.ts
import { theme } from 'antd';

const { defaultAlgorithm } = theme;

export const lightTheme = {
  token: {
    colorPrimary: '#1E5AF7',
    borderRadius: 6,
    fontSize: 14,
    sizeStep: 4,
    sizeUnit: 4,
  },
  algorithm: defaultAlgorithm,
  components: {
    Button: {
      controlHeight: 32,
      borderRadius: 6,
    },
    Table: {
      headerBg: '#F5F7FA',
      rowHoverBg: '#EBF2FF',
    },
  },
};

// App.tsx 中使用
<ConfigProvider theme={lightTheme}>
  <App />
</ConfigProvider>
```




## 3. 色彩系统

### 3.1 主色调（品牌色）

| 用途 | Seed Token     | 色值    |
| ---- | -------------- | ------- |
| 主色 | `colorPrimary` | #165DFF |

### 3.2 功能色（语义色）

| 类型      | Seed Token     | 色值    |
| --------- | -------------- | ------- |
| 成功      | `colorSuccess` | #00b42a |
| 警告      | `colorWarning` | #ff7d00 |
| 错误/高危 | `colorError`   | #f53f3f |
| 信息      | `colorInfo`    | #165DFF |

### 3.3 中性色

| 类型       | Seed Token      | 色值    |
| ---------- | --------------- | ------- |
| 基础文本色 | `colorTextBase` | #000000 |
| 基础背景色 | `colorBgBase`   | #FFFFFF |

其它中性色由主题算法自动生成，以下语义色值可供参考：

| 用途           | Alias Token        | 色值    |
| -------------- | ------------------ | ------- |
| 组件容器背景色 | `colorBgContainer` | #FFFFFF |
| 布局背景色     | `colorBgLayout`    | #F5F5F5 |
| 一级边框色     | `colorBorder`      | #E5E9F0 |

### 3.4 扩展色（安全告警风险等级）

| 风险等级 | 色值    | 使用场景         |
| -------- | ------- | ---------------- |
| 高危     | #E34D4D | 阻断、高风险告警 |
| 中危     | #FFB74D | 需关注的安全事件 |
| 低危     | #FFE57F | 提示性告警       |


## 4. 字体与排版

### 4.1 字体族

为确保中英文环境下的良好显示，同时避免使用过度泛滥的通用字体（如 Inter、Roboto），推荐以下字体组合：

- **西文字体**：`'Instrument Sans'`, `'DM Sans'`（可通过 CDN 或自托管加载，仅影响数字和英文）
- **中文字体**：`'PingFang SC'`（macOS/iOS）、`'Microsoft YaHei'`（Windows）
- **后备字体**：`'Segoe UI'`, `sans-serif`

通过修改 `fontFamily` Seed Token 实现：

```tsx
token: {
  fontFamily: "'Instrument Sans', 'DM Sans', 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif",
}
```

若无法加载西文特色字体，可直接使用 `'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif`，并通过字重和字母间距制造视觉差异。

代码块/日志内容建议使用等宽字体：`'JetBrains Mono', 'SF Mono', 'Fira Code', monospace`

### 4.2 字号与行高

| 用途              | Token              | 推荐值 |
| ----------------- | ------------------ | ------ |
| 页面主标题        | `fontSizeHeading1` | 20px   |
| 模块标题          | `fontSizeHeading4` | 16px   |
| 正文 / 表格内容   | `fontSize`         | 14px   |
| 辅助说明 / 标签   | `fontSizeSM`       | 12px   |
| 小号注释 / 时间戳 | `fontSizeXS`       | 11px   |

### 4.3 标题层级映射

| 组件                | 对应 Token         | 推荐配置   |
| ------------------- | ------------------ | ---------- |
| `<Title level={1}>` | `fontSizeHeading1` | 20px / 600 |
| `<Title level={2}>` | `fontSizeHeading2` | 18px / 500 |
| `<Title level={3}>` | `fontSizeHeading3` | 16px / 500 |
| `<Title level={4}>` | `fontSizeHeading4` | 14px / 500 |
| `<Title level={5}>` | `fontSizeHeading5` | 14px / 400 |


## 5. 组件样式扩展规范

### 5.1 核心原则

使用 Ant Design v6 的 `classNames` 和 `styles` 语义属性进行样式定制，避免传统 CSS 覆盖。

**推荐做法：**

```tsx
<Button 
  classNames={{ root: 'custom-button-root', icon: 'custom-button-icon' }}
  styles={{ root: { borderWidth: 2 }, content: { fontStyle: 'italic' } }}
>
  按钮
</Button>
```

**不推荐做法：**

```css
/* 依赖内部 DOM 结构，v6 升级后可能失效 */
.ant-table .ant-table-thead {
  background-color: #f9fafc;
}
```

### 5.2 常用组件定制指南

| 组件   | 推荐定制方式                         | 注意事项                         |
| ------ | ------------------------------------ | -------------------------------- |
| Button | `classNames.root` / `styles.content` | 使用语义属性覆盖样式             |
| Table  | Component Token (`components.Table`) | 全局样式通过 Token 统一配置      |
| Modal  | `classNames.body` / `styles.wrapper` | 避免使用已废弃的 `wrapClassName` |
| Menu   | Component Token (`components.Menu`)  | 复杂结构调整使用 Token           |

### 5.3 与 Tailwind CSS 结合

`classNames` 属性可与 Tailwind 原子类结合：

```tsx
<Button 
  classNames={{ 
    root: 'bg-black text-white border-none hover:bg-[#2e2e2e]',
    icon: 'text-white/90' 
  }}
>
  按钮
</Button>
```


## 6. 布局与间距

### 6.1 间距系统

间距基于 `sizeStep` 和 `sizeUnit` Seed Token 自动生成：

| 间距 Token               | 推荐值 | 使用场景                 |
| ------------------------ | ------ | ------------------------ |
| `marginXS` / `paddingXS` | 4px    | 图标与文本、紧凑元素间隙 |
| `marginSM` / `paddingSM` | 8px    | 小组件内边距、标签间     |
| `marginMD` / `paddingMD` | 12px   | 字段与标签、按钮组       |
| `margin` / `padding`     | 16px   | 卡片内边距、列表项间隙   |
| `marginLG` / `paddingLG` | 24px   | 内容区边缘、大模块间距   |
| `marginXL` / `paddingXL` | 32px   | 页面主区域间距           |

### 6.2 布局结构

- **左侧导航栏**：宽度 232px（可折叠至 64px）
- **顶部栏**：高度 64px（使用 Layout 组件）
- **右侧内容区**：内边距 24px
- **内容容器**：最大宽度 1400px（超宽屏居中留白），使用 Row/Col 栅格

### 6.3 响应式断点

使用 Ant Design 栅格预设断点：

| 断点  | 宽度     | 栅格列数 |
| ----- | -------- | -------- |
| `xs`  | < 576px  | 24       |
| `sm`  | ≥ 576px  | 24       |
| `md`  | ≥ 768px  | 24       |
| `lg`  | ≥ 992px  | 24       |
| `xl`  | ≥ 1200px | 24       |
| `xxl` | ≥ 1600px | 24       |


## 7. 核心组件使用规范

### 7.1 按钮（Button）

> 所有按钮文案（包括“确定”、“取消”、“提交”、“删除”等）必须使用中文，不使用英文（如 OK / Cancel）

| 场景         | 使用属性                                           | 说明                 |
| ------------ | -------------------------------------------------- | -------------------- |
| 主要操作     | `type="primary"`                                   | 提交、创建、确认     |
| 次要操作     | `type="default"`                                   | 取消、返回、更多操作 |
| 危险操作     | `type="primary" danger` 或 `type="default" danger` | 删除、禁用           |
| 链接样式操作 | `type="link"`                                      | 表格内操作、轻量导航 |
| 文本按钮     | 使用 Typography.Link 或自定义                      | 辅助性操作           |

### 7.2 表单（Form）

> **【校验文案统一句式】**
>
> - 对于 **输入类** 组件（Input、TextArea、InputNumber 等），校验提示文案统一以“请输入”开头，例如：`请输入用户名`、`请输入邮箱地址`。
> - 对于 **选择类** 组件（Select、DatePicker、TreeSelect、Cascader 等），校验提示文案统一以“请选择”开头，例如：`请选择角色`、`请选择日期范围`。
> - 在 Form.Item 的 `rules` 中通过 `message` 字段配置，或使用 `required` 配合自定义 `validator` 时遵循上述格式。

- 表单项高度：32px（紧凑）或 40px（宽松），通过 Component Token `controlHeight` / `controlHeightLG` 全局配置
- 表单项圆角：6px，通过 `borderRadius` Seed Token 配置
- 必填标记：红色星号 * 前置（组件默认）
- 错误提示：位于输入框下方，使用 Form.Item 的 `rules` 配置

### 7.3 表格（Table）

> 表格内的操作按钮（如编辑、删除、查看详情等）应优先使用 `type="link"` 的按钮，避免使用带边框的 `default` 或 `primary` 按钮，以减少视觉干扰。仅当操作极为重要或需要突出时可例外。

全局样式通过 Component Token 配置：

```tsx
components: {
  Table: {
    headerBg: '#F5F7FA',
    headerColor: '#1D2129',
    rowHoverBg: '#EBF2FF',
  },
}
```

- 行高：使用 `size="middle"`（默认 48px）或 `size="small"`（32px）
- 操作列：右对齐

### 7.4 告警提示条（Alert）

直接使用 Alert 组件，通过 `type` 属性区分：

| type      | 使用场景       |
| --------- | -------------- |
| `success` | 操作成功提示   |
| `info`    | 一般信息提示   |
| `warning` | 需关注的警告   |
| `error`   | 错误、拦截警告 |

### 7.5 对话框（Modal）

- 宽度：480px / 720px / 960px（通过 `width` 设置）
- 确认/取消按钮：`okText` 和 `cancelText` 统一为“确定”和“取消”
- 关闭方式：右上角 X、ESC 键、点击遮罩（`maskClosable` 控制）

### 7.6 分页（Pagination）

使用内置 Pagination 组件，默认位置表格底部右侧，支持 `showSizeChanger` 和 `showQuickJumper`。


## 8. 图标

- 图标库：`@ant-design/icons` v6
- 图标尺寸：16px / 20px / 24px，通过 `style={{ fontSize: size }}` 控制
- 交互图标：hover 时变色为主色，禁用态透明度 0.4


## 9. 图表与数据可视化

- 对于 Ant Design 未覆盖的图表场景，推荐搭配 **ECharts** 或 **AntV G2**
- 颜色序列：继承 Ant Design 主题色板
- 图例：位于图表顶部或右上角


## 10. 交互与动效

### 10.1 动效配置

通过 `motion` Seed Token 可全局关闭动画（极端性能场景）：

```tsx
token: { motion: false }
```

### 10.2 加载状态

| 场景          | 推荐组件                 | 说明               |
| ------------- | ------------------------ | ------------------ |
| 全局页面加载  | `<Spin spinning>` + 遮罩 | 或自定义顶部进度条 |
| 局部内容加载  | `<Spin>` 包裹组件        | 配合 `tip` 属性    |
| 列表/表格加载 | `<Skeleton>`             | 骨架屏             |
| 按钮加载      | `<Button loading>`       | 内置支持           |

### 10.3 消息反馈

使用 `App.useApp()` 提供的实例方法：

```tsx
const { message, modal, notification } = App.useApp();
message.success('操作成功');
message.error('操作失败');
```



## 11. 自定义组件封装指南

当现有 Ant Design 组件无法满足特定业务需求（如复杂的数据可视化图例、专有的风险指示器、多维度筛选面板等）时，需要自行封装组件。**自定义组件应严格遵循本规范的设计 Token 系统**，确保视觉一致性、主题可切换性以及交互行为符合整体设计语言。本章适用于指导开发者及 AI 编程助手（如 Claude Code）产出符合规范的组件。

### 11.1 适用场景

- **复合功能单元**：例如带趋势图的风险卡片、多级联动的状态选择器。
- **领域特有可视化**：例如安全事件的威胁时间轴、漏洞评分圆环。
- **轻量级 UI 增强**：例如带等级背景的徽章、自定义步骤指示器。
- **无法通过 Token 或语义样式调整的组件**：需从零实现布局与交互。

### 11.2 封装基本原则

| 原则                | 说明                                                         |
| :------------------ | :----------------------------------------------------------- |
| **Token 驱动样式**  | 所有颜色、间距、字体、圆角等必须通过 `theme.useToken()` 获取主题变量，不使用硬编码数值。 |
| **语义属性暴露**    | 对外提供 `classNames` / `styles` 属性（与 Ant Design v6 风格一致），允许上层应用定制样式。 |
| **受控/非受控兼容** | 对于带状态的组件（如选中、展开），支持 `value` + `onChange` 受控模式及内部状态管理。 |
| **键盘可达与焦点**  | 关键交互元素需支持键盘导航（Tab、Enter、Esc），焦点样式使用主题的 `colorPrimary` 或 `colorBorder`。 |
| **TypeScript 优先** | 提供完整的类型定义，导出 Props 接口。                        |
| **Ref 转发**        | 使用 `forwardRef` 将根 DOM 元素暴露给父组件。                |

### 11.3 引用 Design Token 的标准方式

在自定义组件中，通过 `useToken` Hook 获取当前主题的所有 Token 变量：

tsx

```
import { theme } from 'antd';
import type { GlobalToken } from 'antd';

const MyComponent: React.FC = () => {
  const { token } = theme.useToken();  // token 为 GlobalToken 类型
  return (
    <div style={{ color: token.colorText, fontSize: token.fontSize, borderColor: token.colorBorder }}>
      自定义内容
    </div>
  );
};
```



**常用 Token 映射示例：**

| 样式需求             | 使用的 Token                                                 |
| :------------------- | :----------------------------------------------------------- |
| 背景色（容器）       | `token.colorBgContainer`                                     |
| 背景色（悬停）       | `token.colorBgTextHover`                                     |
| 边框色               | `token.colorBorder`                                          |
| 内边距（中等）       | `token.paddingMD`                                            |
| 圆角                 | `token.borderRadius`                                         |
| 风险扩展色（自定义） | 直接使用规范中的色值，但建议通过 `ConfigProvider` 的 `theme` 注入自定义 Token（若需全局切换）。 |

