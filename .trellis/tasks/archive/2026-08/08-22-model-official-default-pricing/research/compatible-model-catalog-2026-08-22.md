# 兼容视觉模型与官方价格目录（2026-08-22）

## 目录契约

- 本文件是首期静态目录的实施清单，不是运行时抓取结果。目录随应用版本发布并在发版前人工复核。
- 收录范围固定为当前 8 个官方 Provider、仓库现有官方 Base URL、现有 adapter 能以图片输入并取得文本输出、且厂商公开了按输入/输出 Token 计费价格的模型。
- 只收录可自助使用、未被标记为 deprecated/retired、且未进入明确下线窗口的精确模型 ID。官方明确列出的滚动 alias 与固定 snapshot 分别作为精确 ID 收录。
- 候选目录不是调用白名单。用户仍可自由输入目录外 ID；未匹配时不猜价。
- 数值均为每百万 Token 的标准在线、缓存未命中输入价 / 文本输出价。若有上下文阶梯，取该模型最低标准档；若输入模态价格无法由一个平面输入价可靠表达，则不收录。
- 厂商同时发布稳定标价和限时折扣时使用稳定标价。若没有可用的非促销标价，则记录当前官方标准价并附到期风险；目前只有 OpenAI GPT-5.6 Sol 属于此例外。
- 精确匹配键为 `provider + normalizeEndpoint(officialBaseUrl) + trim(modelId)`，模型 ID 大小写敏感。

## 汇总

| Provider | 官方 Base URL | 精确 ID 数 | 币种 |
| --- | --- | ---: | --- |
| OpenAI | `https://api.openai.com/v1` | 33 | USD |
| Anthropic | `https://api.anthropic.com` | 13 | USD |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | 53 | CNY |
| MiniMax | `https://api.minimaxi.com/v1` | 1 | CNY |
| 智谱 | `https://open.bigmodel.cn/api/paas/v4` | 7 | CNY |
| 豆包 | `https://ark.cn-beijing.volces.com/api/v3` | 10 | CNY |
| Kimi | `https://api.moonshot.cn/v1` | 4 | CNY |
| DeepSeek | `https://api.deepseek.com` | 1 | CNY |
| **合计** |  | **122** |  |

## OpenAI（33 个精确 ID）

官方依据：[模型目录](https://developers.openai.com/api/docs/models/all)、[价格](https://developers.openai.com/api/docs/pricing)、[弃用公告](https://developers.openai.com/api/docs/deprecations)。各模型页同时核对 image input、text output、snapshot 与价格。

| 精确模型 ID（同一行复用价格口径） | 输入 / 输出 | 说明 |
| --- | ---: | --- |
| `chat-latest` | 5 / 30 | 当前 Chat 滚动模型 |
| `gpt-4.1`, `gpt-4.1-2025-04-14` | 2 / 8 | alias + snapshot |
| `gpt-4.1-mini`, `gpt-4.1-mini-2025-04-14` | 0.4 / 1.6 | alias + snapshot |
| `gpt-4o`, `gpt-4o-2024-08-06`, `gpt-4o-2024-11-20` | 2.5 / 10 | alias + snapshots |
| `gpt-4o-mini`, `gpt-4o-mini-2024-07-18` | 0.15 / 0.6 | alias + snapshot |
| `gpt-5.1`, `gpt-5.1-2025-11-13` | 1.25 / 10 | alias + snapshot |
| `gpt-5.2`, `gpt-5.2-2025-12-11` | 1.75 / 14 | alias + snapshot |
| `gpt-5.2-pro`, `gpt-5.2-pro-2025-12-11` | 21 / 168 | alias + snapshot |
| `gpt-5.3-codex` | 1.75 / 14 | 当前精确 ID |
| `gpt-5.4`, `gpt-5.4-2026-03-05` | 2.5 / 15 | alias + snapshot |
| `gpt-5.4-mini`, `gpt-5.4-mini-2026-03-17` | 0.75 / 4.5 | alias + snapshot |
| `gpt-5.4-nano`, `gpt-5.4-nano-2026-03-17` | 0.2 / 1.25 | alias + snapshot |
| `gpt-5.4-pro`, `gpt-5.4-pro-2026-03-05` | 30 / 180 | alias + snapshot |
| `gpt-5.5`, `gpt-5.5-2026-04-23` | 5 / 30 | alias + snapshot |
| `gpt-5.5-pro`, `gpt-5.5-pro-2026-04-23` | 30 / 180 | alias + snapshot |
| `gpt-5.6-sol`, `gpt-5.6` | 4 / 20 | 官方明确 alias；当前促销价至少持续至 2026-11-21，且输入超过 272K 有倍率，发版复核必须单列 |
| `gpt-5.6-terra` | 2 / 12 | 当前精确 ID |
| `gpt-5.6-luna` | 0.2 / 1.2 | 当前精确 ID |

排除：Daybreak 系列需要单独审批或受限开通；GPT-4、GPT-4 Turbo、GPT-4.1 nano、GPT-5 基础系列、o1/o3/o4 与弃用页面列出的模型已经 retired/deprecated 或处于明确关闭流程。

## Anthropic（13 个精确 ID）

官方依据：[模型概览](https://platform.claude.com/docs/en/about-claude/models/overview)、[价格](https://platform.claude.com/docs/en/about-claude/pricing)、[弃用与退役](https://platform.claude.com/docs/en/about-claude/model-deprecations)。采用 Global、标准在线、未缓存价。

| 精确模型 ID（同一行复用价格口径） | 输入 / 输出 | 说明 |
| --- | ---: | --- |
| `claude-fable-5` | 10 / 50 | 当前模型 |
| `claude-opus-5` | 5 / 25 | 当前模型 |
| `claude-sonnet-5` | 2 / 10 | 当前模型 |
| `claude-haiku-4-5`, `claude-haiku-4-5-20251001` | 1 / 5 | alias + snapshot |
| `claude-opus-4-8` | 5 / 25 | active legacy |
| `claude-opus-4-7` | 5 / 25 | active legacy |
| `claude-opus-4-6` | 5 / 25 | active legacy |
| `claude-sonnet-4-6` | 3 / 15 | active legacy |
| `claude-sonnet-4-5`, `claude-sonnet-4-5-20250929` | 3 / 15 | alias + snapshot；active legacy |
| `claude-opus-4-5`, `claude-opus-4-5-20251101` | 5 / 25 | alias + snapshot；active legacy |

排除：Mythos 5/Preview 为 invite-only；Claude 4.1、Claude 4、Sonnet 4、Haiku 3.5 等已 retired。官方“not sooner than”生命周期承诺不是明确下线公告，因此仍为 active 的 legacy 型号可收录。

## 通义千问（53 个精确 ID）

官方依据：[视觉模型能力](https://help.aliyun.com/en/model-studio/vision-model/)、[模型价格](https://help.aliyun.com/en/model-studio/model-pricing)、[OpenAI Chat 兼容接口](https://help.aliyun.com/en/model-studio/qwen-api-via-openai-chat-completions)、[Qwen-Omni](https://help.aliyun.com/en/model-studio/qwen-omni)、[Qwen-OCR API](https://help.aliyun.com/en/model-studio/qwen-vl-ocr-api-reference)、[GUI-Plus](https://help.aliyun.com/en/model-studio/gui-automation)。采用中国北京地域的最低标准在线档；旧公共域仍为官方兼容域。

| 精确模型 ID（同一行复用价格口径） | 输入 / 输出 | 口径 |
| --- | ---: | --- |
| `qwen3.8-max` | 12 / 36 | ≤1M；原生视觉 |
| `qwen3.8-27b` | 3 / 12 | ≤1M；原生视觉 |
| `qwen3.7-max-2026-06-08` | 12 / 36 | ≤1M；仅该 snapshot 为视觉版本 |
| `qwen3.7-plus`, `qwen3.7-plus-2026-05-26` | 2 / 8 | ≤256K；使用稳定标价，不采用限时 20% 折扣 |
| `qwen3.7-flash`, `qwen3.7-flash-2026-07-15` | 0.2 / 0.8 | ≤32K |
| `qwen3.6-plus`, `qwen3.6-plus-2026-04-02` | 2 / 12 | ≤256K |
| `qwen3.6-flash`, `qwen3.6-flash-2026-04-16` | 1.2 / 7.2 | ≤256K |
| `qwen3.6-35b-a3b` | 1.8 / 10.8 | 非分层标准价 |
| `qwen3.6-27b` | 3 / 18 | 非分层标准价 |
| `qwen3.5-plus`, `qwen3.5-plus-2026-02-15`, `qwen3.5-plus-2026-04-20` | 0.8 / 4.8 | ≤128K |
| `qwen3.5-flash`, `qwen3.5-flash-2026-02-23` | 0.2 / 2 | ≤128K |
| `qwen3.5-397b-a17b` | 1.2 / 7.2 | ≤128K |
| `qwen3.5-122b-a10b` | 0.8 / 6.4 | ≤128K |
| `qwen3.5-27b` | 0.6 / 4.8 | ≤128K |
| `qwen3.5-35b-a3b` | 0.4 / 3.2 | ≤128K |
| `qwen3.5-omni-plus`, `qwen3.5-omni-plus-2026-03-15` | 7 / 40 | 文本/图片/视频统一输入价、仅文本输出 |
| `qwen3.5-omni-flash`, `qwen3.5-omni-flash-2026-03-15` | 2.2 / 13.3 | 文本/图片/视频统一输入价、仅文本输出 |
| `qwen3.5-ocr` | 0.5 / 2 | OCR Chat Completions |
| `qwen3-vl-plus`, `qwen3-vl-plus-2025-12-19`, `qwen3-vl-plus-2025-09-23` | 1 / 10 | ≤32K |
| `qwen3-vl-flash`, `qwen3-vl-flash-2026-01-22`, `qwen3-vl-flash-2025-10-15` | 0.15 / 1.5 | ≤32K |
| `qwen3-vl-235b-a22b-thinking` | 2 / 20 | thinking-only |
| `qwen3-vl-235b-a22b-instruct` | 2 / 8 | non-thinking |
| `qwen3-vl-32b-thinking` | 2 / 20 | thinking-only |
| `qwen3-vl-32b-instruct` | 2 / 8 | non-thinking |
| `qwen3-vl-30b-a3b-thinking` | 0.75 / 7.5 | thinking-only |
| `qwen3-vl-30b-a3b-instruct` | 0.75 / 3 | non-thinking |
| `qwen3-vl-8b-thinking` | 0.5 / 5 | thinking-only |
| `qwen3-vl-8b-instruct` | 0.5 / 2 | non-thinking |
| `qvq-max` | 8 / 32 | 仅流式输出；现有 adapter 已使用 stream |
| `qvq-plus` | 2 / 5 | 仅流式输出；现有 adapter 已使用 stream |
| `qwen-vl-max` | 1.6 / 4 | legacy 但未弃用/下线 |
| `qwen-vl-plus` | 0.8 / 2 | legacy 但未弃用/下线 |
| `qwen-vl-ocr`, `qwen-vl-ocr-latest`, `qwen-vl-ocr-2025-11-20` | 0.3 / 0.5 | 当前 alias/latest/snapshot |
| `qwen-vl-ocr-2025-08-28`, `qwen-vl-ocr-2025-04-13`, `qwen-vl-ocr-2024-10-28` | 5 / 5 | 官方仍列出的旧 snapshot |
| `gui-plus`, `gui-plus-2026-02-26` | 1.5 / 4.5 | OpenAI Chat、图片输入、文本动作输出 |

排除：

- `qwen3.7-max` 当前指向纯文本 `2026-05-20`，不能因同系列的 `2026-06-08` 支持视觉而给 alias 猜价或猜能力。
- `qwen3.8-2.4t-a95b`、`qwen3.7-max-2026-05-20` 等为纯文本输入。
- Qwen3-Omni-Flash、Qwen-Omni-Turbo 等将文本与图片输入、纯文本与多模态输出拆成不同单价；当前一个 `inputPerMillion` 不能准确表达，故排除。Qwen3.5 Omni 的文本/图片/视频输入是统一价，因此可收录文本输出切片。
- Qwen3-Omni-Captioner 仅做音频理解；实时音频、生成、Embedding、Rerank、图像/视频生成等不符合当前 adapter 能力或计费单位。
- 历史 QVQ snapshot 虽在发布历史中出现，但当前价格表没有逐个精确 ID 的标准价映射，因此首期只收录当前价格表明确列出的 `qvq-max` 与 `qvq-plus`。

## MiniMax（1 个精确 ID）

官方依据：[按量计费](https://platform.minimaxi.com/docs/guides/pricing-paygo)、[OpenAI 兼容接口](https://platform.minimaxi.com/docs/api-reference/text-openai-api)。

| 精确模型 ID | 输入 / 输出 | 口径 |
| --- | ---: | --- |
| `MiniMax-M3` | 2.1 / 8.4 | 标准服务、≤512K、未缓存 |

排除：其它 M 系列当前未通过该 OpenAI 兼容接口提供图片输入；语音、图片和视频产品不是输入/输出 Token 对话模型。

## 智谱（7 个精确 ID）

官方依据：[模型概览](https://docs.bigmodel.cn/cn/guide/start/model-overview)、[模型价格](https://bigmodel.cn/pricing)、各模型详情页与 [Chat Completions 参数](https://docs.bigmodel.cn/cn/guide/start/concept-param)。

| 精确模型 ID | 输入 / 输出 | 口径 |
| --- | ---: | --- |
| `glm-5v-turbo` | 5 / 22 | ≤32K |
| `glm-4.6v` | 1 / 3 | ≤32K |
| `glm-4.6v-flashx` | 0.15 / 1.5 | ≤32K |
| `glm-4.6v-flash` | 0 / 0 | 官方免费 |
| `glm-4.1v-thinking-flashx` | 2 / 2 | 官方公布单一 Token 价，输入/输出均按该价表示 |
| `glm-4.1v-thinking-flash` | 0 / 0 | 官方免费 |
| `glm-4v-flash` | 0 / 0 | 官方免费 |

排除：GLM-OCR 使用专用 layout parsing 接口；AutoGLM-Phone 使用专用智能体动作协议；旧 GLM-4.5V 不在当前模型概览中。

## 豆包（10 个精确 ID）

官方依据：[模型列表](https://docs.volcengine.com/docs/82379/1330310?lang=zh)、[模型推理价格](https://docs.volcengine.com/docs/82379/1544106?lang=zh)。模型列表于 2026-08-17 更新，价格页于 2026-08-20 更新；只保留明确列为多模态理解且未标记“即将下线”的 ID。

| 精确模型 ID | 输入 / 输出 | 口径 |
| --- | ---: | --- |
| `doubao-seed-evolving` | 6 / 30 | 滚动模型、≤32K |
| `doubao-seed-2-1-pro-260628` | 6 / 30 | ≤32K |
| `doubao-seed-2-1-turbo-260628` | 3 / 15 | ≤32K |
| `doubao-seed-2-0-pro-260215` | 3.2 / 16 | ≤32K |
| `doubao-seed-2-0-lite-260428`, `doubao-seed-2-0-lite-260215` | 0.6 / 3.6 | ≤32K |
| `doubao-seed-2-0-mini-260428`, `doubao-seed-2-0-mini-260215` | 0.2 / 2 | ≤32K |
| `doubao-seed-2-0-code-preview-260215` | 3.2 / 16 | ≤32K |
| `doubao-seed-character-260628` | 0.8 / 2 | 标准在线、非音频输入 |

排除：Seed 1.8、Seed 1.6 Vision、旧 Code Preview、Seed 1.5 Vision 等已被当前模型表标记“即将下线”。价格页的产品族名称不当作可调用 ID；只有模型表列出的精确 snapshot/rolling ID 进入目录。

## Kimi（4 个精确 ID）

官方依据：[当前模型列表](https://platform.kimi.com/docs/models)、[Kimi K3](https://platform.kimi.com/docs/guide/kimi-k3-quickstart)、[K2.7 Code](https://platform.kimi.com/docs/guide/kimi-k2-7-code-quickstart)、[K3 价格](https://platform.kimi.com/docs/pricing/chat-k3)、[K2.7 Code 价格](https://platform.kimi.com/docs/pricing/chat-k27-code)、[K2.6 价格](https://platform.kimi.com/docs/pricing/chat-k26)。

| 精确模型 ID | 输入 / 输出 | 口径 |
| --- | ---: | --- |
| `kimi-k3` | 20 / 100 | 1M 上下文统一标准价、未缓存 |
| `kimi-k2.7-code` | 6.5 / 27 | 标准版、未缓存 |
| `kimi-k2.7-code-highspeed` | 13 / 54 | 高速版、未缓存 |
| `kimi-k2.6` | 6.5 / 27 | 标准在线、未缓存 |

排除：`kimi-k2.5` 与 Moonshot V1/Vision 已停止向新用户开放，并公告 2026-08-31 正式下线；Kimi K2 系列已于 2026-05-25 下线。

## DeepSeek（1 个精确 ID）

官方依据：[模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)。

| 精确模型 ID | 输入 / 输出 | 口径 |
| --- | ---: | --- |
| `deepseek-v4-flash-vision-exp` | 3 / 9 | 北京时间高峰、缓存未命中；避免以空闲价低估 |

排除：当前同端点其它 V4 模型为纯文本；空闲价 1.5 / 4.5 和缓存命中价不进入平面默认值。

## 发布复核要求

1. 对每个 Provider 重新核对模型能力页、价格页与生命周期/下线页。
2. 检查 alias 当前指向是否仍具备图片输入；不能只按模型族继承能力。
3. 检查固定 snapshot 是否仍可自助调用且有明确价格映射。
4. 检查促销到期、最低上下文档、地域和服务层级是否变化；GPT-5.6 Sol 必须在 2026-11-21 前复核。
5. 更新静态目录版本、来源日期与完整目录不变量测试；不在运行时联网同步。
