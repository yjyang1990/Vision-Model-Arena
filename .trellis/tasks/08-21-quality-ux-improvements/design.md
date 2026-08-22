# Technical Design — Product quality and structured results improvements

## Architecture and Boundaries

- 保持现有 React + TypeScript + Tailwind CSS 纯前端架构，生产输出仍为静态 `dist/`，直接部署到 Vercel 免费计划。
- 图片继续只在浏览器内转为 Base64 并直接发送到用户配置的模型 API，不新增上传、代理或服务端逻辑。
- 配置和历史继续使用现有 IndexedDB；不升级数据库版本，不迁移历史记录。
- 只在现有页面和组件体系内补齐交互，不引入 UI 框架、Toast 系统、JSON 编辑器或数据网格依赖。

## Data Flow and Contracts

### Maximum output tokens

- 定义受限类型与选项常量：`2048 | 4096 | 8192`，页面状态默认 `4096`。
- 选择器位于本轮运行设置中；创建运行快照时写入现有 `maxOutputTokens` 字段，同轮所有模型读取同一值。
- 历史结构已有该字段，因此无需 IndexedDB schema 变更；旧记录继续按自身快照展示。

### Provider completion and truncation

- 保留 Provider 的终止原因，并用共享判断函数识别“达到输出上限”：Anthropic `max_tokens` 与 OpenAI `response.incomplete` 的相关原因统一映射为“已完成但可能截断”。
- reducer 保留已收到的文本，不将截断误记为普通完整成功，也不丢弃结果。
- 结果卡和历史详情根据已持久化的 `finishReason` 派生截断提示；现有非截断记录保持兼容。
- 截断导致 JSON 不完整时显示原文和截断说明，不显示误导性的 JSON 解析错误。

### Model readiness

- 在模型配置领域层增加共享纯函数，统一计算 `ready` 与具体原因：未启用、不支持图片、缺少 API Key、未通过连接测试等。
- 自动选择、手动选择、运行前校验和界面提示都使用同一结果，避免判定漂移。
- 未就绪配置仍在列表中展示，但禁用选择；其说明提供打开对应配置的动作。
- 配置变化使已选模型失去就绪状态时，将其移出选择并显示一条非阻塞说明。

### Structured output

- `ModelOutput` 只在终态尝试解析结构化输出，组件内保存轻量的“表格 / 原文”视图状态。
- 对象数组表格增加行号列，表头使用 sticky；表格容器自身承担横向和纵向滚动。
- 嵌套值继续通过现有递归表格展示，不增加模态、展开页面或可折叠树。
- 解析器严格接受 JSON 标准空白，并设置最大深度/节点数等工作量边界；越界或非法输入回退为原文。
- 大整数继续保留原始词法，避免 JavaScript Number 精度损失。

### Feedback and async failures

- 复用现有内联状态样式，通过 `role="alert"`、`role="status"` 或 `aria-live` 提供辅助技术反馈，不新增全局 Toast 系统。
- 复制操作在当前卡片内短暂显示成功；剪贴板失败显示可重试的失败文本。
- 历史读取、导出、清空、评价和配置写入统一捕获异常；失败时结束 loading，并保留重试或继续使用路径。
- 评价允许乐观更新，但持久化失败时回滚并明确说明未保存。

### Loading and visual consistency

- 使用 `React.lazy`/`Suspense` 懒加载历史列表、历史详情和配置抽屉，保持现有路由与交互不变。
- Provider SDK 保持当前动态 import。
- `theme-color` 与当前浅色视觉令牌同步；全部新增样式继续使用 Tailwind CSS。

## Test Design

- 将稳定的合法图片夹具放入 `tests/fixtures/`，不依赖 `.trellis/tasks/` 生命周期。
- Provider 浏览器测试全部拦截网络请求并返回确定性流式结果，不读取真实密钥、不连接外部模型服务。
- 单元测试覆盖输出选项、截断映射、就绪判定、严格 JSON 边界、大整数、复杂度回退和复制/异步错误反馈。
- Playwright 覆盖 375、768、1024、1440、1536x1024 五个视口，以及图片、三模型结果、JSON 宽表、配置、取消、重试、评价与复制路径。

## Compatibility and Migration

- 无数据库升级；现有配置、历史记录和明文 API Key 保持可读。
- 新 UI 对旧记录缺失或未知终止原因采取普通完成展示，不阻断历史详情。
- 所有变更按功能批次提交，任何批次都可以独立回退，不影响静态部署边界。

## Trade-offs

- 选择卡片内局部滚动而不是放大模态，减少状态、焦点管理和移动端适配复杂度；代价是超宽表在三列布局中的可视宽度有限，但可通过原文视图与局部滚动完整访问。
- 使用轻量解析边界而不是虚拟化或专用 JSON 组件，足以保护个人使用场景并控制包体；极端复杂数据将显示原文。
- 使用内联反馈而不是全局通知系统，减少依赖与视觉噪声，但反馈只在相关操作附近显示。

## Operational and Rollback Notes

- 实施前按项目规则对每个拟修改的现有函数、类或方法执行 GitNexus upstream impact；HIGH/CRITICAL 风险先向用户告警。
- 每个阶段完成后运行相关测试；最终执行全套质量门禁和 GitNexus `detect_changes`。
- 若懒加载影响首屏或路由恢复，可单独回退该批次，不阻塞功能与可靠性改进。
