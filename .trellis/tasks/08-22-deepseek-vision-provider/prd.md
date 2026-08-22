# DeepSeek 官方视觉服务商

## Goal

让个人用户在现有模型配置中直接选择 DeepSeek，填写官方 API Key 后使用 DeepSeek 官方实验性视觉模型进行图片理解，并继续保持 Vercel Hobby 纯静态部署和浏览器直连架构。

## Confirmed Facts

- DeepSeek 官方视觉模型 ID 为 `deepseek-v4-flash-vision-exp`，当前标记为实验性模型。
- 官方 OpenAI 兼容 Base URL 为 `https://api.deepseek.com`，视觉请求使用 `/chat/completions`。
- 官方视觉文档支持 `image_url` Data URL、Bearer 鉴权、流式返回以及 JPEG、PNG、GIF、WebP。
- 2026-08-22 使用当前 Production Origin、POST 和 `authorization,content-type` 的标准预检实测返回允许跨域。
- 现有 `OpenAIChatAdapter` 已发送相同的标准多模态请求，并会忽略不含 `data:` 的 SSE keep-alive 注释帧。
- Provider 预设、图标、配置表单和 IndexedDB schema 均由 `ProviderKind` 与中央 preset 表驱动，不需要新增数据库版本。

## Requirements

### R1. 服务商预设

- 新增稳定标识 `deepseek`，并将 DeepSeek 放入“国内官方”服务商分组。
- 默认显示名称使用 `DeepSeek V4 Vision Exp`，Base URL 使用 `https://api.deepseek.com`，模型 ID 使用 `deepseek-v4-flash-vision-exp`。
- 默认启用图片输入；Base URL、模型 ID、显示名称和图片支持状态仍允许用户编辑。
- 平台图标复用中央 preset 元数据，不新增品牌图片资源。

### R2. 请求与兼容

- DeepSeek 复用现有原生 `OpenAIChatAdapter`，不新增 SDK、适配器、代理或特殊请求 Header。
- 正式运行和连接测试继续发送提示词及图片 Data URL，并只显式发送 Authorization 与 Content-Type。
- DeepSeek 的 SSE keep-alive 注释不得造成协议错误，正常 content、usage、finish reason 和 `[DONE]` 继续按统一事件处理。
- 旧配置、旧历史和其他服务商行为保持兼容；IndexedDB 不迁移、不改版本。

### R3. 文档与验证

- README 增加 DeepSeek，并明确其默认预设是官方实验性视觉模型。
- 配置 E2E 覆盖 DeepSeek 的 Base URL 和模型 ID 自动填充。
- 单元测试覆盖 Provider schema、国内分组、preset 与 registry 完整性；契约测试覆盖 DeepSeek keep-alive SSE。
- 自动化测试只使用本地 mock，不读取用户 Key 或调用真实付费接口。

## Acceptance Criteria

- [ ] 新增模型时可在“国内官方”分组选择 DeepSeek。
- [ ] 选择 DeepSeek 后自动填入 `https://api.deepseek.com` 和 `deepseek-v4-flash-vision-exp`，并保持字段可编辑。
- [ ] DeepSeek 配置可保存到现有 IndexedDB、完成连接测试并参与图片识别。
- [ ] DeepSeek 使用现有 Chat Completions Data URL 请求，不出现 SDK Header 或新服务端组件。
- [ ] SSE keep-alive 注释被忽略，正常文本、usage、finish reason 和终态仍可解析。
- [ ] OpenAI、Anthropic、通义千问、MiniMax、智谱、豆包、Kimi 和自定义配置不回退。
- [ ] TypeScript、Lint、单元/契约测试、配置 E2E、完整 E2E、构建和静态产物检查通过。
- [ ] 生产产物仍为纯静态资源，不包含真实 Key、Function、服务端代码或 Source Map。

## Out of Scope

- 为文本模型 `deepseek-v4-flash` 或 `deepseek-v4-pro` 增加图片代理。
- 使用 Files API 上传图片、增加 detail 设置或支持多图片。
- 增加实验模型专属徽标、价格同步、思考过程 UI 或 DeepSeek 特有参数。
- 使用真实 DeepSeek API Key 进行自动化或本地付费冒烟测试。
