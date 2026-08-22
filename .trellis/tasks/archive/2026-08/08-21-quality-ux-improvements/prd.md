# Product quality and structured results improvements

## Goal

在保持纯前端、个人使用、IndexedDB 明文配置和 Vercel 免费静态部署边界不变的前提下，完成审计中确认的全部改进：恢复可靠 CI、避免长 OCR/JSON 静默截断、提高结构化结果表格的可读性、让模型就绪状态和错误反馈清晰可操作，并补齐真实交互验证。

## Background and Confirmed Facts

- 当前桌面首页在 1280px 下为 `477px + 737px` 双栏，无页面级水平溢出；视觉令牌和固定图片预览已经稳定，不需要再次重做整体风格。
- TypeScript、ESLint、28 项单元/组件测试、覆盖率与静态产物检查通过。
- GitHub Quality Workflow 会执行 `npm run test:e2e`，但 `tests/e2e/arena.spec.ts:3-4` 仍引用已归档任务目录；实际图片位于 `.trellis/tasks/archive/2026-08/08-21-vision-model-arena/research/design/arena-main.png`，因此当前 E2E 上传夹具路径失效。
- `src/features/arena/ArenaPage.tsx:156-167` 将所有正式识别的 `maxOutputTokens` 固定为 `2048`。
- `finishReason` 已进入结果状态，但结果卡不展示；Anthropic 的 `max_tokens` 终止会被 reducer 记为 `succeeded`，用户无法区分完整结果与截断结果。
- `ModelOutput` 已支持对象、对象数组、普通数组和嵌套 JSON 表格，但当前没有表格/原文切换、对象数组行号或固定表头。
- 首页会自动选择最多三个启用且支持图片的配置，但选择器不显示连接状态，未测试模型与已连接模型的外观一致。
- 图片错误、运行错误和部分配置错误是普通文本；配置搜索框只有 placeholder；复制没有成功/失败反馈。
- 历史读取、导出、清空、历史评价和 Arena 评价持久化存在未统一捕获的异步失败路径。
- Provider SDK 已动态加载；生产主包约 474 KB 原始大小，属于可优化但不阻塞个人静态使用的级别。

## Requirements

### R1 — CI and browser regression reliability

- 将图片夹具迁移到不会随 Trellis 任务归档而移动的 `tests/fixtures/`。
- 保持所有 Provider E2E 请求为本地拦截，不调用真实服务，不使用真实 API Key。
- 修复并运行完整 Playwright 套件，覆盖 375、768、1024、1440、1536x1024。
- 新增已上传图片、三模型结果、JSON 宽表、配置抽屉、复制反馈、评价、取消和重试的关键验收路径。

### R2 — Complete and observable model output

- 取消不可见的固定 2048 Token 限制，为单次运行提供 `2048 / 4096 / 8192` 最大输出 Token 选择器，默认值为 `4096`。
- 将用户选择的最大输出值写入现有运行快照和历史，不改变历史数据库版本；一次比较中的所有模型使用同一数值。
- 当 Provider 因输出上限结束时，结果不得仅显示为普通“成功”；界面必须明确标注可能被截断，并保留已有文本。
- JSON 因截断无法形成完整结构时，显示原文和截断原因，不误报为表格解析失败。

### R3 — Structured result usability

- JSON 默认继续显示为语义表格，同时提供“表格 / 原文”切换；原文必须与 Provider 返回值完全一致。
- 对象数组增加稳定行号；长表头在纵向滚动时保持可见；宽表只能在自身容器内横向滚动。
- 嵌套数据继续在当前单元格中递归展示，不删除或省略数据；异常深度或复杂度按 R7 安全回退原文。
- 展示保持在现有结果卡内，不增加全屏模态、单卡展开模式或复杂树形折叠系统。
- Arena 结果与历史详情复用同一套展示行为；历史详情也可复制原文并获得反馈。

### R4 — Model readiness clarity

- 首页已选模型和添加模型列表必须同时呈现启用、图片支持、API Key 和连接测试形成的就绪状态。
- 未就绪模型保留可见但禁止选择，并显示具体阻塞原因及进入对应模型配置的直接操作。
- 不可运行状态必须指出具体模型和具体原因，并提供进入该模型配置的直接操作。
- 自动选择只考虑已就绪模型；配置从就绪变为未就绪时从已选列表移除并给出说明，手动选择与配置状态变化后的行为保持一致且可预测。

### R5 — Accessible feedback and controls

- 图片、运行、配置、历史和持久化错误使用适当的 `role="alert"` 或 `aria-live`，成功状态使用非打断式状态播报。
- 配置搜索框具有可访问名称；表单错误通过 `aria-invalid` 与 `aria-describedby` 关联到字段。
- 复制原文显示成功状态；剪贴板不可用或被拒绝时显示可操作失败提示。
- 所有新增交互保持至少 44px 目标、可见焦点和 `prefers-reduced-motion` 行为。

### R6 — Async operation resilience

- 历史列表/详情加载、导出、清空、评价和配置操作不得产生未处理 Promise rejection。
- 失败后页面退出永久 loading 状态，保留可重试或可继续操作的 UI。
- 评价可以先乐观更新，但持久化失败必须回滚或明确提示未保存。

### R7 — JSON parser correctness and bounded work

- JSON 空白严格限制为标准允许的空格、Tab、CR、LF；非标准空白不误判为合法 JSON。
- 保留大整数原始词法，并覆盖空对象、空数组、普通数组、转义字符串、指数数字、代码围栏、非法 JSON 和深层结构测试。
- 流式阶段不重复执行完整结构解析；只在适合展示结构化终态时解析。
- 对异常深度或异常复杂结构安全回退到原文，不阻塞页面。

### R8 — Lightweight performance and visual polish

- 在不改变路由行为的前提下懒加载历史页、历史详情和配置抽屉，Provider SDK 继续保持动态加载。
- 将浏览器 `theme-color` 与当前白色/Qwen-inspired 视觉令牌同步。
- 不引入新的 UI 框架、CSS 文件、运行时 CDN 或重型 JSON/表格依赖。

## Acceptance Criteria

- [ ] AC1：GitHub Quality Workflow 的全部命令可通过；E2E 不再引用 `.trellis/tasks/` 下会移动的夹具。
- [ ] AC2：用户能在 `2048 / 4096 / 8192` 中选择最大输出 Token，默认 `4096` 且同轮模型保持一致；`max_tokens`/输出上限终止有明确截断提示，历史恢复后仍保留。
- [ ] AC3：合法 JSON 可在当前结果卡内切换表格和原文；对象数组有行号、表头固定，宽表和长表在局部滚动且不造成页面级溢出；不增加独立放大或复杂折叠交互。
- [ ] AC4：每个模型的就绪状态和阻塞原因可见；未就绪模型不可选择且能一键进入对应配置，自动选择不会加入未就绪模型。
- [ ] AC5：复制、图片校验、运行、配置、历史和评价的成功/失败均有视觉与辅助技术反馈，没有未处理异步异常。
- [ ] AC6：标准 JSON 边界、大整数、深层/复杂结构和流式终态均有回归测试；异常输入安全回退原文。
- [ ] AC7：五个规定视口在空状态、图片状态、三模型结果、JSON 宽表和配置抽屉状态下无页面级水平溢出或不可达操作。
- [ ] AC8：`npm run typecheck`、`npm run lint`、`npm run test:coverage`、`npm run build`、`npm run verify:dist`、`npm run test:e2e` 与 `git diff --check` 全部通过。
- [ ] AC9：生产构建仍为纯静态 `dist/`，无真实密钥、图片内容、Source Map、Vercel Function 或服务端输出。

## Out of Scope

- 后端、Vercel Functions、代理 API、图片上传服务、云数据库、账户或多人协作。
- 暗色模式、主题切换、Qwen 品牌资源、整体信息架构重做。
- 真实 Provider 自动化调用、真实 API Key 测试或 CI 外部网络依赖。
- IndexedDB schema 迁移、历史中持久化原图、API Key 导出或跨设备同步。
- Markdown/HTML 富文本渲染、语法高亮器、专业数据网格、虚拟滚动或第三方表格框架。
- 全屏结果模态、单卡展开模式或复杂的嵌套树折叠交互。
