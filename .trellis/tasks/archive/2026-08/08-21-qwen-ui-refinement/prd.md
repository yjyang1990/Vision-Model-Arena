# Qwen-inspired UI refinement

## Goal

在保留视觉模型竞技场现有信息架构、业务流程、浏览器端数据边界和 Tailwind CSS 技术约束的前提下，把当前已经成形的 Qwen-inspired 视觉基础进一步收敛为一个“下一步明确、层级安静、移动端与辅助技术都可顺畅使用”的 AI 工作台。

本轮价值不在于再次更换颜色或圆角，而在于让首次进入、模型配置、开始识别、查看结果和回到 Arena 的路径清晰可执行。

## Background and Confirmed Facts

- 2026-08-22 实机捕获的 Qwen 首页以白色画布、单一注意力中心、大面积浅灰功能面、低阴影、少量蓝色主操作和安静的次级标签建立层级；证据为 `research/audit/01-qwen-home-1440.png`。
- 当前 Arena 已完成主要视觉映射：`src/styles/index.css` 使用白色画布、`#f7f8fc` 软表面、`#082dff` 主色、20px 卡片圆角、弱边框和低阴影；无需再做全局换肤。
- 当前桌面首页保持上传/配置双栏和结果区顺序，移动端按上传、配置、结果纵向排列；固定图片预览和结构化结果表格已经存在且必须保留。
- 首次进入且没有就绪模型时，真正的阻塞路径是 `添加模型 → 禁用项 → 前往配置`，但界面最醒目的蓝色控件仍是不可用的 `开始识别`；证据为 `research/audit/02-arena-home-empty-1440.png`、`03-arena-model-menu-1440.png` 和 `src/features/arena/ArenaPage.tsx:211-217,325-374`。
- 移动端历史入口隐藏文字后没有可访问名称；视觉隐藏的文件输入仍以英文 `Choose File` 作为第二个可聚焦上传控件暴露；证据为当前 DOM 快照、`src/app/AppShell.tsx:25-37` 和 `src/features/arena/ArenaPage.tsx:225-231`。
- 配置抽屉已经有 `aria-modal`、Escape、焦点圈定、关闭后焦点恢复、遮罩 API Key、滚动内容和固定保存栏；但桌面遮罩只覆盖抽屉左侧，抽屉又从 68px 顶栏下方开始，导致右上导航仍未被遮挡，背景应用也未从辅助技术树隔离；证据为 `research/audit/04-model-config-sheet-1440.png`、`05-model-config-sheet-bottom-1440.png` 和 `src/features/model-config/ModelConfigSheet.tsx:191-228,407-416`。
- 历史空状态只有说明，没有返回 Arena 的操作；证据为 `research/audit/06-history-empty-1440.png` 和 `src/features/history/HistoryPage.tsx:76-112`。
- 当前测试已经覆盖 375、768、1024、1440 和 1536x1024 的页面溢出与配置抽屉可达性。本轮必须扩展行为断言，而不是替换现有响应式基线。
- GitNexus 索引已于 2026-08-22 更新。`AppShell`、`ArenaPage`、`ModelConfigSheet`、`HistoryPage` 的 upstream impact 均为 LOW；前两者直接影响 `App` 与 UI 测试，后两者未发现上游业务流程。

## Requirements

### R1 — First-use readiness and primary-action hierarchy

- 当就绪且支持图片的模型少于两个时，在模型选择区域展示明确的就绪进度与阻塞原因，例如 `0 / 2 个模型已就绪`。
- 提供单一主操作 `配置模型`，直接打开对应配置；未指定目标时优先打开第一个未就绪内置配置。
- `开始识别` 只在图片、提示词、至少两个模型和就绪状态全部满足后承担页面主视觉；禁用时不得比当前可执行的 `配置模型` 更抢眼。
- 提示信息同时表达图片与模型两个前置条件，不得只报告先匹配到的单一阻塞原因。
- 不新增独立 onboarding 页面、步骤向导或账户流程。

### R2 — Clear and controlled model picker

- 将无状态 `<details>` 菜单改为受控选择浮层，并保留当前选择顺序和 `getModelReadiness` 单一判定来源。
- 已就绪模型提供一个明确的选择控件；未就绪模型不再同时展示禁用复选框和分离的修复链接，而是展示原因与一个 `配置` 操作。
- 浮层支持 Escape、点击外部关闭、关闭后焦点回到触发器，并在打开配置抽屉时进入可预测状态。
- 375px 下浮层不得超出视口或遮挡无法恢复的核心操作；模型名称、Provider 和就绪状态保持可辨认。

### R3 — Correct modal isolation for model configuration

- 保留右侧配置抽屉、68px 全局顶栏和移动端全屏配置形态。
- 桌面遮罩覆盖完整视口；即使抽屉仍从顶栏下方开始，抽屉上方的右侧导航也必须被遮挡并禁止交互。
- 抽屉打开时，背景应用从键盘、指针和辅助技术导航中隔离；关闭后完整恢复并把焦点返回打开控件。
- 保留现有表单、连接测试、启停、删除、Token 价格、清除本地数据和固定保存栏行为。

### R4 — Mobile navigation and upload accessibility

- 历史入口在所有断点都有稳定的可访问名称；图标隐藏文本时不得形成空名称链接。
- 移动端使用明确且不会意外省略的短产品名，同时保留完整首页可访问名称。
- 上传流程只暴露一个语义明确的控件；不得同时出现英文原生文件按钮和中文自定义按钮。
- 所有变更继续满足 44px 目标、可见 `focus-visible` 和 `prefers-reduced-motion`。

### R5 — Useful empty and blocked states

- 历史为空时提供 `开始一次对比` 操作返回 Arena；无数据时导出/清空操作隐藏或明显降级，避免成为首要视觉元素。
- Arena 空结果继续说明卡片顺序规则，但在未就绪状态下优先帮助用户完成配置。
- 加载、错误、没有配置、没有就绪模型、没有历史和没有结果必须有彼此不同且可操作的文案。

### R6 — Targeted Qwen-inspired visual polish

- 保留现有语义色、系统字体、圆角层级和单一 Tailwind 全局入口。
- 只在不削弱结构的前提下进一步降低外层卡片边框/阴影存在感，统一页面级留白、标题层级和次级文案颜色。
- 高纯度蓝色主要用于当前可执行的主操作、选中状态和必要反馈；不可执行控件不得形成错误的视觉主导。
- 不复制 Qwen Logo、营销区块、产品文案、首页单输入框信息架构或受版权保护资源。

### R7 — Populated-state visual verification

- 使用本地拦截 Provider 的确定性测试数据捕获已配置、已上传、运行中、部分失败、全部完成、JSON 宽表和历史详情状态。
- 只修复审计确认的层级、可达性或响应式问题；不改变 ResultCard 顺序、模型输出原文、JSON 解析、复制、评价、重试、取消或历史持久化语义。
- 结果卡在三列桌面与单列移动端都不得产生页面级水平溢出。

### R8 — Technical and product boundaries

- 保持 React 19、TypeScript、Tailwind CSS v4、`src/styles/index.css` 唯一全局样式入口和纯静态 Vercel 部署。
- 不修改 Provider 请求协议、图片处理、Arena orchestrator、IndexedDB schema、API Key 存储或历史数据结构。
- 不新增 UI 框架、CSS Modules、CSS-in-JS、外部字体、运行时 CDN、分析脚本或服务端组件。

## Acceptance Criteria

- [x] AC1：1440px 首次进入且无就绪模型时，用户无需打开隐藏菜单即可看见就绪进度、具体阻塞原因和唯一主操作 `配置模型`；`开始识别` 不再形成错误视觉主导。
- [x] AC2：已就绪模型可在受控浮层中选择，未就绪模型只有一个明确配置动作；Escape、外部点击、打开抽屉和关闭后焦点恢复均可预测。
- [x] AC3：配置抽屉打开时完整遮挡并隔离背景应用，右上历史/模型入口不可被鼠标、键盘或辅助技术访问；关闭后焦点返回触发器。
- [x] AC4：375px 下产品名不出现含义不清的截断；历史链接具有 `历史记录` 可访问名称；可访问树和顺序焦点中只有一个图片上传动作。
- [x] AC5：历史空状态包含可用的 `开始一次对比` 链接并返回 Arena；无历史时不可用管理动作不抢占视觉层级。
- [x] AC6：1440px 的 Arena、配置抽屉和历史页继续呈现白色画布、浅灰功能面、少量高纯度蓝色、大圆角、弱边框和低阴影，且未复制 Qwen 品牌或营销结构。
- [x] AC7：空状态、配置完成、图片已上传、运行中、部分失败、全部完成、JSON 宽表、历史列表和历史详情均完成真实浏览器截图验收。
- [x] AC8：375、768、1024、1440 和 1536x1024 五个视口无页面级水平溢出、不可达操作、文本遮挡或固定栏覆盖内容。
- [x] AC9：图片上传、预设切换、最大输出 Token、并发识别、失败隔离、取消、重试、复制、评价、配置保存/测试/启停/删除、历史恢复和数据清理行为无回归。
- [ ] AC10：`npm run typecheck`、`npm run lint`、`npm run test:coverage`、`npm run build`、`npm run verify:dist`、`npm run test:e2e` 与 `git diff --check` 通过；GitNexus `detect_changes` 只报告预期 UI 符号和流程。

AC10 保留未勾选：本次 UI 范围的 19 个 E2E 用例全部通过，但完整 `npm run test:e2e`
为 19/20；唯一失败是主分支既有的豆包预设 ID 不一致（实现为
`doubao-seed-2-0-pro-260215`，测试期待 `doubao-seed-2-1-pro-260628`），本任务未修改
Provider 默认值或协议。其余命令均通过，GitNexus 变更检查仅包含预期 UI、测试和文档范围。

## Out of Scope

- Qwen 品牌名称、Logo、插画、营销卡片、新闻/研究区块或单输入框首页克隆。
- 暗色模式、主题切换、账户系统、新导航层级、多人协作或新的业务功能。
- 后端、Vercel Functions、代理 API、图片上传服务、云数据库、IndexedDB 迁移或 Provider 协议变更。
- Markdown/HTML 富文本、专业数据网格、全屏结果模态、复杂树形折叠、外部字体或大量动画。
- 使用真实 API Key 或在自动化测试中调用真实 Provider。

## Key Decisions

- Qwen 只作为视觉层级和表面语言参考；现有上传/配置双栏与并排结果是产品骨架，不改成 Qwen 的单输入框首页。
- 优先修复“下一步不明确、模态不完整、移动端可访问名称缺失”三个结构性问题，再做窄范围视觉抛光。
- 配置抽屉继续保留 68px 顶栏边界，但遮罩必须覆盖包括抽屉上方在内的完整视口。
- 使用确定性的本地 Provider 拦截完成结果态视觉验收，不使用真实凭据。

## Risks and Deferred Items

- `ArenaPage` 体量较大，模型选择浮层重构可能影响选择同步；实施时应抽出有界的 `ModelPicker` 组件并用现有就绪纯函数驱动。
- 背景 `inert` 与嵌套确认弹窗需要验证层级切换，避免配置抽屉与确认弹窗同时把彼此错误隔离。
- 截图不能证明完整 WCAG 合规；实施验收需补充键盘遍历、可访问名称和至少一次 VoiceOver 手工检查。
- 当前审计未使用真实 Provider，也未捕获真实网络波动；这些不改变本轮 UI MVP 行为，仍维持本地确定性测试边界。
