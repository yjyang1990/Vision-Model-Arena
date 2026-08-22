# Qwen inspired UI refinement

## Goal

将视觉模型竞技场改进为更接近 Qwen 首页的安静、现代 AI 工作台风格，同时保留当前竞技场的信息架构、功能流程和浏览器端技术边界。确认并保持 Tailwind CSS 作为全局唯一样式管线。

## Background and Confirmed Facts

- 参考页面为 `https://qwen.ai/home`。2026-08-21 实测其核心视觉参数包括：白色画布、`#f7f8fc` 浅灰蓝功能面、`#082dff` 高纯度蓝色主按钮、24px 大输入区圆角、12px 工具标签圆角、胶囊主按钮、弱边框和几乎无阴影。
- 当前项目使用 Tailwind CSS `4.3.3` 与 `@tailwindcss/vite`：`vite.config.ts` 已注册插件，`src/styles/index.css` 首行 `@import 'tailwindcss'`，`src/main.tsx` 全局且仅一次导入该入口。
- `src/styles/index.css` 是 `src/` 下唯一 CSS 文件；组件样式使用 Tailwind utility class，并通过 `@theme inline` 暴露语义色彩令牌。
- 现有功能布局已经稳定：68px 顶栏、上传/配置双栏、结果卡片固定顺序、右侧模型配置抽屉、历史列表和详情页。
- 现有可访问性约束必须保留：44px 交互目标、可见焦点、减少动画、持久标签和弹窗焦点管理。

## Requirements

- 将 Qwen 风格映射到现有产品，而不是复制 Qwen 品牌、Logo、营销文案或首页内容结构。
- 保留当前页面信息架构与业务交互；视觉层重构不得改变图片处理、模型配置、连接测试、识别运行、历史记录或 IndexedDB 行为。
- 使用单一语义令牌系统统一以下样式：白/浅灰蓝表面、黑灰文字、高纯度蓝色主操作、弱边框、卡片/控件/胶囊三级圆角和低阴影层级。
- Arena 首页采用更宽松留白、更柔和功能面和更少视觉分割线；上传区、统一指令区与结果区仍保持原来的阅读顺序。
- 图片上传区使用固定高度预览窗口；任何宽高比的图片都在窗口内等比完整显示，不裁切，也不能用固有尺寸改变页面高度。文件信息和操作栏固定在预览窗口底部。
- 模型返回完整合法的 JSON 对象或数组时，结果卡和历史详情自动解析为表格：对象展示字段和值，对象数组自动推导列，普通数组展示序号和值，嵌套结构递归为子表格；普通文本与不完整的流式 JSON 保持原样，复制仍使用模型原始输出。
- 顶栏、共享按钮、状态标签、确认弹窗、配置抽屉、结果卡片、历史列表与历史详情使用一致的 Qwen-inspired 视觉语言。
- 全局继续使用 Tailwind CSS v4：
  - 保留一个全局 CSS 入口；
  - 设计令牌通过 `:root` 与 `@theme inline` 提供给 Tailwind utilities；
  - 组件外观使用 Tailwind class；
  - 不新增 CSS Modules、styled-components、Emotion 或第二套主题系统。
- 不使用外部字体或运行时 CDN，继续采用系统字体栈以满足静态 Vercel 部署约束。
- 响应式继续覆盖 375、768、1024、1440 和 1536x1024；移动端配置抽屉仍应完整可操作。

## Acceptance Criteria

- [ ] 1440px 首页在不改变功能结构的前提下，清晰呈现 Qwen-inspired 的白色画布、浅灰蓝表面、蓝色主操作、大圆角、弱边框和低阴影风格。
- [ ] 顶栏、Arena、结果卡、模型配置抽屉、确认弹窗、历史列表和历史详情共享同一套颜色、圆角、阴影和交互状态。
- [ ] 所有组件样式继续由 Tailwind utilities 与唯一的 `src/styles/index.css` 全局入口驱动；不存在第二个 CSS 文件或 CSS-in-JS 样式系统。
- [ ] 375、768、1024、1440、1536x1024 五个视口无水平溢出、文本遮挡或不可达操作。
- [ ] Hover、Pressed、Disabled、Loading、Focus-visible 状态均清晰；交互目标不小于 44px，并遵守 `prefers-reduced-motion`。
- [ ] API Key 仍为默认遮罩输入；连接测试、保存、启停、删除、清空与弹窗焦点行为保持通过。
- [ ] 横图、竖图和超长图加载前后，上传卡片与相邻配置卡片位置稳定；预览使用 `object-contain` 且操作栏始终可见。
- [ ] 完整 JSON 对象、数组和 JSON 代码围栏以响应式语义表格展示；嵌套结构可读、大整数原文不被改写，普通文本和不完整 JSON 不被误解析。
- [ ] 图片上传、预设切换、并发识别、失败隔离、重试、取消、复制、评价和历史恢复行为无回归。
- [ ] `npm run typecheck`、`npm run lint`、`npm run test:coverage`、`npm run build`、`npm run verify:dist` 与 `git diff --check` 通过；真实浏览器完成桌面和移动视觉验收。

## Out of Scope

- Qwen Logo、插画、品牌名称、营销区块或受版权保护的页面资源。
- 暗色模式、主题切换、账户系统、导航重构或新的产品功能。
- 后端、Vercel Functions、图片上传服务、数据库迁移或模型请求协议调整。
- 外部字体、渐变特效、玻璃拟态、拟物阴影或大量动画。

## Key Decision

推荐把 Qwen 作为视觉语言参考，同时保持现有竞技场结构为产品骨架。若直接复制 Qwen 的单输入框首页结构，会牺牲多模型对比、配置与结果并排展示，是本任务明确不采用的方向。
