# 官方模型价格核验（2026-08-22）

## 核验范围与口径

- 本文件记录 `src/core/provider-presets.ts:20-101` 中 8 个当前默认模型的基线；扩展后的 122 个兼容精确模型 ID 另见 `compatible-model-catalog-2026-08-22.md`。`openai-chat` 是自定义兼容端点，不存在统一官方价。
- 价格均来自模型厂商官方页面，核验时间为 2026-08-22（Asia/Shanghai）。
- 当前应用只支持输入、输出每百万 Token 两个平面单价、币种和版本说明（`src/core/model-config.ts:30-36`）；它不能表达缓存、上下文阶梯、峰谷时段、Batch、Priority 或地域倍率。
- 当前 Provider 适配器只保留总输入/输出 Token，未保留缓存命中 Token（`src/infrastructure/providers/openai-chat-adapter.ts:33-40,168-169`；`src/infrastructure/providers/openai-adapter.ts:60-64`；`src/infrastructure/providers/anthropic-adapter.ts:60-78`）。

## 精确匹配结果

| 预设 / 模型 ID | 官方标准价格 | 当前平面结构可直接表达 | 官方来源 |
| --- | --- | --- | --- |
| OpenAI / `gpt-4.1-mini` | USD 0.40 输入、1.60 输出、0.10 缓存输入 / 百万 Token | 可表达未缓存标准价；不能表达缓存价 | [GPT-4.1 mini 模型页](https://developers.openai.com/api/docs/models/gpt-4.1-mini) |
| Anthropic / `claude-sonnet-4-6` | USD 3 输入、15 输出、0.30 缓存命中 / 百万 Token；缓存写入另计；`inference_geo=us` 为 1.1 倍 | 可表达默认 global 的普通输入/输出；不能表达缓存与 US-only 倍率 | [Claude Pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| 阿里云百炼 / `qwen3-vl-plus`（华北 2） | CNY 1/10（0–32K）、1.5/15（32–128K）、3/30（128–256K）输入/输出 / 百万 Token；缓存另有折扣 | 只能表达其中一档 | [阿里云百炼模型价格](https://help.aliyun.com/zh/model-studio/model-pricing) |
| MiniMax / `MiniMax-M3` 标准服务 | CNY 2.10/8.40（≤512K）、4.20/16.80（>512K）输入/输出 / 百万 Token；缓存读取分别为 0.42/0.84；Priority 为标准价 1.5 倍 | 只能表达其中一档；当前请求未设置 Priority | [MiniMax 按量计费](https://platform.minimaxi.com/docs/guides/pricing-paygo) |
| 智谱 / `glm-4.6v`（官方展示名 GLM-4.6V） | CNY 1/3（0–32K）、2/6（32–128K）输入/输出 / 百万 Token；缓存命中 0.2/0.4 | 只能表达其中一档 | [智谱价格页](https://bigmodel.cn/pricing) |
| 火山方舟 / `doubao-seed-2-0-pro-260215` | CNY 3.2/16（0–32K）、4.8/24（32–128K）、9.6/48（128–256K）输入/输出 / 百万 Token | 只能表达其中一档 | [火山方舟模型推理计费](https://www.volcengine.com/docs/84458/1585097?lang=zh&redirect=1) |
| Kimi / `kimi-k2.6` | CNY 6.50 输入、27 输出、1.10 缓存命中 / 百万 Token | 可表达未缓存价；不能表达缓存价 | [Kimi API 开放平台](https://platform.kimi.com/) |
| DeepSeek / `deepseek-v4-flash-vision-exp` | CNY 1.5/4.5（空闲）、3/9（高峰）输入/输出 / 百万 Token；缓存命中为 0.05/0.10；高峰为北京时间 09:00–12:00、14:00–18:00 | 只能表达一个时段且不能表达缓存 | [DeepSeek 模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) |

## 仓库现状

- `createDefaultModelConfigs()` 只创建 OpenAI 与 Anthropic 两条初始记录，两者价格均为 `null`（`src/core/model-config.ts:126-163`）。
- 选择服务商预设会填充名称、Base URL、模型 ID 和视觉能力，但不会填充价格（`src/features/model-config/ModelConfigSheet.tsx:328-356`）。
- 配置表单已经允许用户启用价格并编辑输入价、输出价、币种与版本（`src/features/model-config/ModelConfigSheet.tsx:686-714`）；保存后由现有 IndexedDB repository 持久化（`src/infrastructure/storage/model-config-repository.ts:52-80`）。
- `ensureDefaults()` 仅在模型配置表完全为空时写入初始记录；升级用户的已有记录不会自动得到新默认值（`src/infrastructure/storage/model-config-repository.ts:37-50`）。
- 成本计算用一次运行开始时快照中的平面价格乘总输入/输出 Token；缺少 usage 或价格时返回 `null`（`src/core/pricing.ts:13-29`，`src/core/arena/reducer.ts:53-104`）。历史记录因此不会被以后修改的配置价格追溯改写。

## 关键产品取舍

### 方案 A：常用单档官方默认价（已确认 MVP）

- 新预设使用“标准在线、缓存未命中、常用最小上下文档”作为默认值。
- Qwen、智谱、豆包使用 0–32K 档；MiniMax 使用 ≤512K 档。
- DeepSeek 已确认默认采用高峰价，以避免低估。
- `version` 明确记录核验日期与适用口径，例如 `官方价 2026-08-22 · ≤32K · 未缓存`。
- 优点：复用现有 `PricingConfig`、表单、成本计算与历史结构；改动可控。
- 限制：跨价格阶梯、缓存命中或 DeepSeek 空闲时段的估算不会与最终账单完全一致。

### 方案 B：精确官方计费规则（本期未选择）

- 扩展价格 schema 以表达上下文阶梯、缓存、峰谷时段、地域/服务层级，并扩展 Provider usage 归一化。
- 成本计算、历史快照、表单、IndexedDB 兼容和测试矩阵都需同步改造。
- 优点：官方复杂规则可精确计算。
- 代价：范围显著扩大，且不同 Provider 的 usage 返回字段不一致；部分账单维度可能仍无法从流式响应可靠取得。

## 研究结论

- “官方价格作为默认值、支持修改”在现有结构上可以低风险实现，但只能承诺一种被清楚标注的默认估算口径。
- 若验收要求与厂商最终账单精确一致，则现有平面价格结构不足，必须选择方案 B。
- 官方价格变化快；无论选择哪种方案，都应将来源与核验日期保留在代码注释/测试或价格元数据中，不应在运行时抓取厂商网页。

## 扩展为多模型价格目录的可行性

用户进一步提出覆盖每个平台的更多模型，使其它模型 ID 也能自动匹配。官方资料表明该方向可行，但不适合按“平台全部模型”字面实现；最终兼容边界与逐 ID 核验结果已固化到 `compatible-model-catalog-2026-08-22.md`：

- [OpenAI 模型目录](https://developers.openai.com/api/docs/models) 和 [Anthropic 价格页](https://platform.claude.com/docs/en/about-claude/pricing) 可以集中核对多款对话模型及 Token 价格，但仍存在缓存、服务模式、地域等额外维度。
- [阿里云百炼价格页](https://help.aliyun.com/zh/model-studio/model-pricing) 同时列出大量模型版本、地域和上下文阶梯；同一模型 ID 在不同地域可以有不同价格，因此不能只按 provider + model ID 匹配。
- [MiniMax 按量计费页](https://platform.minimaxi.com/docs/guides/pricing-paygo) 同时包含语言、语音、视频、图像和 MCP，计费单位包括 Token、字符、秒、张和次；当前 `PricingConfig` 只能表达输入/输出 Token 价格。
- Kimi 将[模型列表](https://platform.kimi.com/docs/models)与[推理价格](https://platform.kimi.com/docs/pricing/chat)分开维护，且模型存在下线计划，说明目录需要版本化和定期人工复核。
- DeepSeek 等平台的可用模型与价格也会更新或弃用，运行时依赖网页抓取无法提供稳定、可审计的一致契约。

推荐范围是“当前 8 个平台、现有官方 Base URL、现有 adapter 可调用、支持图片输入 + 文本输出、官方有 Token 价格的模型”。这能满足用户输入其它视觉模型 ID 时自动匹配，同时排除文本转语音、图片生成、视频生成等当前 Arena 无法运行或无法计价的模型。所有条目仍使用静态 registry、精确三元组匹配和已确认的平面默认口径；无法可靠表达的模型保持未配置。

## 多模型目录的生命周期边界

官方目录不是一张永久稳定的“全部模型”清单，首期还需要明确生命周期与模型 ID 口径：

- [Anthropic 模型概览](https://platform.claude.com/docs/en/about-claude/models/overview)区分固定 snapshot、官方 alias 与仅受邀开放的模型；[模型弃用说明](https://platform.claude.com/docs/en/about-claude/model-deprecations)还区分 active、legacy、deprecated、retired。
- [Qwen 价格页](https://help.aliyun.com/en/model-studio/model-pricing)同时列出滚动 alias 和日期 snapshot；例如当前 alias 会注明等同于哪个日期版本。
- [Kimi 模型列表](https://platform.kimi.com/docs/models)仍展示目前可调用但已停止向新用户开放、且将在 2026-08-31 下线的模型；把这类条目写入静态目录会在发版后很快失效。
- [MiniMax OpenAI 兼容说明](https://platform.minimaxi.com/docs/api-reference/text-openai-api)显示，当前 M 系列中只有 `MiniMax-M3` 支持该接口的图片输入；其它有 Token 价格的文本模型不能仅凭“有价格”进入视觉模型目录。

因此“全部”必须是经过能力、计费结构、访问状态和生命周期过滤后的可维护集合，而不是把价格页上的每一行直接复制进 registry。
