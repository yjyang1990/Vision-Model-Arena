# Technical Design: 国内模型官方 API 直连

## 1. Architecture and Boundaries

保持当前浏览器直连拓扑：

```text
ModelConfigSheet
  -> provider preset (brand, base URL, model ID)
  -> ModelConfigRepository / IndexedDB
  -> VisionProviderAdapter registry
       openai       -> OpenAI Responses SDK adapter
       anthropic    -> Anthropic Messages SDK adapter
       qwen         -> shared native OpenAI Chat adapter
       minimax      -> shared native OpenAI Chat adapter
       zhipu        -> shared native OpenAI Chat adapter
       doubao       -> shared native OpenAI Chat adapter
       kimi         -> shared native OpenAI Chat adapter
       openai-chat  -> shared native OpenAI Chat adapter
  -> normalized events -> ArenaOrchestrator -> existing reducer/UI/history
```

不增加后端或远程持久化。新代码只扩展 `core` 平台契约、`infrastructure/providers` 协议映射和现有配置 UI。

## 2. Domain Model and Presets

### 2.1 Provider identifiers

将 `ProviderKind` 扩展为：

```ts
type ProviderKind =
  | 'openai'
  | 'anthropic'
  | 'qwen'
  | 'minimax'
  | 'zhipu'
  | 'doubao'
  | 'kimi'
  | 'openai-chat';
```

`openai-chat` 表示用户自定义的 OpenAI Chat Completions 兼容端点。原有 `openai` 仍表示 Responses API，`anthropic` 仍表示 Messages API，因此旧记录语义不变。

### 2.2 Static provider definitions

新增纯数据定义，包含：

- provider ID、中文标签和分组；
- 默认显示名称、官方 Base URL、推荐模型 ID；
- 协议适配类型：Responses、Messages 或 Chat Completions；
- UI 图标色/短标识所需的非敏感元数据。

协议映射不写入 IndexedDB。配置只持久化 provider ID 与当前可编辑字段，避免为可推导数据增加迁移负担。

### 2.3 Backward compatibility

- Zod 枚举扩展后，旧 `openai` 和 `anthropic` 记录继续通过校验。
- IndexedDB store 和索引不变，`DATABASE_VERSION` 保持 1。
- 旧历史快照中的 provider 值继续由扩展后的 `ProviderIcon` 渲染。
- 不自动给已有用户插入五条空配置；用户通过“新增”选择平台，避免配置列表膨胀。

## 3. Configuration UX

服务商下拉按“国内官方 / 国际官方 / 自定义”分组。新建配置默认仍为 OpenAI，保持现有行为。

选择某个平台时：

1. 更新 provider、默认显示名称、Base URL、推荐模型 ID和图片支持。
2. 比较切换前后规范化 Origin；若不同，立即清空 API Key。
3. 清除可见连接状态、tested key 和 tested time。
4. 用户可继续覆盖显示名称、Base URL 和模型 ID。

编辑旧配置时不因打开表单而重写任何值；仅在用户主动改变服务商时应用预设。切换路径但 Origin 相同仍使测试契约失效，但不清空 Key。

连接契约 key 继续覆盖 provider、规范化 Base URL、API Key、模型 ID 和视觉支持。现有 repository 保存逻辑会在 provider/path/key 变化时清除持久化连接状态。

## 4. Native Chat Completions Adapter

### 4.1 Request URL

`resolveChatCompletionsUrl(baseUrl)` 使用 `URL` 操作 pathname：

- Base URL 未以 `/chat/completions` 结尾时追加该路径；
- 已是完整 endpoint 时原样使用；
- 保留查询参数，不用字符串拼接破坏 `?query`；
- 继续依赖保存阶段的 HTTPS、凭据和 fragment 校验。

### 4.2 Request body and headers

```ts
headers: {
  Authorization: `Bearer ${config.apiKey}`,
  'Content-Type': 'application/json',
}

body: {
  model: config.modelId,
  stream: true,
  max_tokens: input.maxOutputTokens,
  messages: [{
    role: 'user',
    content: [
      { type: 'text', text: input.prompt },
      { type: 'image_url', image_url: { url: input.image.dataUrl } },
    ],
  }],
}
```

不发送 `stream_options` 或平台专属 thinking 参数，以最小共同契约优先；响应中出现 usage 时仍解析。`redirect: 'error'` 防止凭据随重定向到未知 Origin。

### 4.3 Network validation and SSE state machine

- 非 2xx：安全读取 JSON 中常见 `error.message`、`message` 或 MiniMax `base_resp.status_msg`，构造带 HTTP status 的错误；正文长度受限且最终通过 `sanitizeProviderError` 脱敏。
- 2xx 但 Content-Type 非 `text/event-stream`、body 缺失：协议错误。
- 使用 `TextDecoder` 增量读取 `ReadableStream`，支持任意字节分块、LF/CRLF 与多个 `data:` 行。
- 每个非 `[DONE]` 数据块用 Zod `safeParse` 校验 Chat chunk 的 choices、delta、finish reason 和 usage。
- 文本 delta 映射为 `model_text_delta`；usage 累积为最后已知值。
- 收到 finish reason 记录终态，收到 `[DONE]` 或带终态的正常 EOF 后依次发出 usage（即使为 null）和 completed。
- `[DONE]` 前后均没有可确认终态、JSON 畸形、空流或 reader 抛错时发出 `model_failed`。
- AbortError 继续经现有 orchestrator 区分用户取消和 deadline timeout。

MiniMax 的兼容 SDK 示例允许出现累计文本。适配器维护已输出缓冲：若下一段等于/包含完整已有前缀，只输出新增后缀；否则按标准增量追加。该行为需要独立契约测试，避免重复展示。

### 4.4 Adapter registry

创建一个 `OpenAIChatAdapter` 实例，并在 registry 中显式映射五家国内 provider 及 `openai-chat`。所有映射满足现有 `VisionProviderAdapter`，因此 `ArenaOrchestrator` 无需知道协议细节。

## 5. Error and Security Contracts

- Fetch 明确发送的 Header 白名单只有 Authorization、Content-Type；测试断言不存在任何 `x-stainless-*`。
- API Key 不进入错误字符串、SSE schema、provider preset、历史快照或 console。
- HTTP 401/403、404、429 复用现有错误分类；其它 4xx 为 protocol mismatch，5xx 为 provider error。
- 浏览器无 Response 的 `TypeError` 仍显示 CORS/网络不可区分，不声称前端能确定预检失败原因。
- provider 或目标 Origin 变化时，在测试按钮可触发前清除旧 Key，避免将一个平台的 Key 发给另一个平台。

## 6. UI Scope

保持现有右侧配置 sheet 和 Tailwind 视觉体系，只改必要内容：

- 服务商下拉增加分组与预设；
- 选项下显示简短协议/可编辑提示，不增加高级配置页；
- `ProviderIcon` 为新增平台提供一致的彩色短标识，不加载远程品牌资产；
- 保持 44px 控件、可见 label、键盘操作、focus ring 和所有既有断点。

Arena 与历史卡片仅通过扩展后的 provider icon 获得平台辨识，不改变结果布局。

## 7. Validation Strategy

- Unit：provider schema/preset、endpoint 拼接、旧配置兼容、provider 切换导致连接状态失效。
- Contract：请求 URL/Header/body、跨 chunk SSE、CRLF、文本/累计文本、usage、finish reason、`[DONE]`、HTTP 分类、畸形/空/非 SSE。
- E2E config：选择五家平台的预设值、切 Origin 清 Key、测试连接按钮与 mock 成功/失败。
- E2E arena：两个 Chat 平台收到相同 Data URL/提示词，流式输出和失败隔离正常。
- Full gate：typecheck、lint、coverage、build、static dist verification、Playwright、diff check。

自动化测试不得发真实平台请求。真实端点冒烟测试只在用户另行授权并提供有效密钥时执行。

## 8. Rollback

- 新增 adapter 和 provider definitions 是独立模块；若 Chat 适配异常，可回退 provider enum/registry/UI 入口，不触碰 IndexedDB 结构。
- 由于没有数据库版本迁移，回滚到旧版本后旧 OpenAI/Anthropic 配置仍可用；新 provider 记录会在旧版本中无法解析，这是发布回滚前需要说明的唯一兼容限制。
- 发布前保留上一 Vercel deployment，出现真实 CORS/协议回归时可立即回滚静态版本。
