# 国内模型官方 API 直连支持

## Goal

让个人用户在现有视觉模型竞技场中选择国内模型平台预设，填写各平台官方 API Key 和视觉模型 ID，由浏览器直接调用官方接口完成图片理解、连接测试和并排对比，同时保持 Vercel Hobby 纯静态部署。

## Confirmed Facts

- 首期国内平台确定为通义千问、MiniMax、智谱 GLM、豆包和 Kimi；继续支持 OpenAI、Anthropic 及自定义兼容端点。
- 图片只存在于页面内存，以 Base64/Data URL 直接发送给用户选择的模型平台。
- 模型配置和明文 API Key 继续保存在当前 Origin 的 IndexedDB；历史不保存图片或 API Key。
- 当前统一 `VisionProviderAdapter`、连接测试、并发编排、错误脱敏和历史安全投影可以复用。
- 五家国内平台的首期接口都可使用 Bearer 鉴权与 OpenAI Chat Completions 多模态消息；2026-08-22 的标准 Header 预检实测均允许当前 Vercel Origin。
- 现有 OpenAI Responses 与 Anthropic Messages SDK 适配器保留；国内平台不借用会注入额外 Header 的浏览器 SDK。

## Requirements

### R1. 纯前端边界

- 不新增 Vercel Function、API Route、Cloudflare Worker、自建代理、聚合网关、云数据库或对象存储。
- Vercel 继续只发布静态 `dist`，模型 API Key 不进入环境变量或构建产物。
- 端点必须允许浏览器 CORS；前端不提供绕过浏览器安全策略的方案。

### R2. 服务商预设

- 配置界面提供通义千问、MiniMax、智谱 GLM、豆包、Kimi、OpenAI、Anthropic 和自定义 OpenAI Chat 兼容端点选项。
- 选择官方平台时自动填入显示名称、官方 Base URL、推荐视觉模型 ID 和图片支持状态；用户仍可编辑这些字段。
- 切换到不同 Origin 的平台时立即清空表单中的旧 API Key，并使旧连接测试结果失效。
- 平台标识与协议适配映射由应用静态定义；五家国内平台复用同一 Chat Completions 适配器。
- 保存、编辑、搜索、启停、删除和 IndexedDB 明文持久化行为保持现状。

### R3. Chat Completions 浏览器适配器

- 使用原生 `fetch` 请求 `{baseUrl}/chat/completions`；若用户填入完整 endpoint，则不重复追加路径。
- 仅显式发送 `Authorization: Bearer <API_KEY>` 和 `Content-Type: application/json`，不发送 `x-stainless-*` 等 SDK Header。
- 请求包含 `stream: true`、模型 ID、输出上限，以及由共享提示词和图片 Data URL 构成的多模态 user message。
- 增量解析跨网络分块的 SSE、CRLF/LF、`data:`、`[DONE]`、文本 delta、finish reason 和可用 usage。
- 网络响应在进入应用状态前进行运行时校验；HTTP 错误、畸形 JSON、非 SSE、空流和缺少终态均转换为现有安全错误类型。
- 连接测试复用相同适配器、内置小图和短提示词，不调用 `/models` 代替视觉能力验证。

### R4. 兼容与安全

- `ModelConfig.provider` 扩展为新的平台标识；原有 `openai | anthropic` 记录仍是合法数据，不要求 IndexedDB 结构迁移。
- 服务商、Base URL、API Key、模型 ID 或图片支持变化后，旧连接状态不能继续生效。
- OpenAI/Anthropic 旧配置、竞技场顺序、失败隔离、取消/超时、固定图片预览、提示词预设、JSON 表格结果、历史和重试不得回退。
- API Key 只允许出现在模型配置记录和目标官方 Origin 的鉴权 Header 中，不进入历史、日志、URL、错误详情、导出或测试快照。

## Acceptance Criteria

- [x] 新增配置时可选择五家首期国内官方平台，并自动得到正确的可编辑预设值。
- [x] 切换到不同官方 Origin 会在发起任何测试前清除旧 Key，测试结果在契约字段变化后立即失效。
- [x] 每家国内平台均可通过同一原生 `fetch` Chat 适配器进行视觉连接测试和正式运行。
- [x] Chat 请求包含同一提示词与同一图片 Data URL，且不包含 `x-stainless-*` 或浏览器 SDK 专用 Header。
- [x] 同时运行至少两个不同官方平台时，输出顺序稳定、文本流式出现、单个平台失败不影响兄弟卡片。
- [x] SSE 文本、usage、finish reason、`[DONE]`、分块边界、HTTP 错误、非 SSE、畸形数据和缺少终态都有自动化契约覆盖。
- [x] 升级后可读取并使用旧 OpenAI/Anthropic 配置与历史，不丢失已有 API Key。
- [x] 单元、Provider 契约、配置 E2E、竞技场 E2E、类型检查、Lint、覆盖率、构建和静态产物检查全部通过。
- [x] 生产产物仍为纯静态资源，不包含 Function、服务器代码、Source Map 或凭据。

## Out of Scope

- 百度千帆、腾讯混元、讯飞星火；它们因鉴权或协议差异在后续任务评估。
- 对不支持浏览器 CORS 的端点增加代理、桌面壳或浏览器安全绕过。
- 统一充值、统一账单、平台代理 Key、服务端密钥托管、账号系统或跨设备同步。
- 实时同步模型目录和价格、自动读取账号可用模型、视频/音频/文件上传协议。
- 使用真实用户密钥的自动化或 CI 测试；真实端点冒烟测试需单独授权并由用户承担调用费用。
