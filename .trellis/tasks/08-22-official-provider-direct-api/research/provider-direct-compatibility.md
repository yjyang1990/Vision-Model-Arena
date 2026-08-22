# Research: 国内官方视觉模型浏览器直连兼容性

Date: 2026-08-22

## Conclusion

首期五家国内平台均可通过浏览器原生 `fetch` 使用 OpenAI Chat Completions 风格的多模态请求。最小共同请求为 Bearer API Key、JSON 请求体、`stream: true`、text + `image_url` 内容块以及 Base64 Data URL 图片。

不要使用 OpenAI/Anthropic 浏览器 SDK 调用这些兼容端点。SDK 会添加 `x-stainless-*` 或 `anthropic-dangerous-direct-browser-access` 等额外 Header，而平台 CORS 预检不一定允许它们。原生 `fetch` 只发送标准 Header，可以消除已经复现的 MiniMax 预检失败来源。

## Official Contracts

| Platform | Base URL preset | Recommended vision model | Evidence |
| --- | --- | --- | --- |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3-vl-plus` | [阿里云 OpenAI Chat 兼容文档](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)明确支持 `image_url` 和 Base64 Data URL；工作空间/地域用户可编辑 Base URL。 |
| MiniMax | `https://api.minimaxi.com/v1` | `MiniMax-M3` | [MiniMax OpenAI 兼容文档](https://platform.minimaxi.com/docs/api-reference/text-openai-api)及用户提供的 2026-08 文档明确说明 M3 支持图片、视频、流式输出和 Chat Completions；图片上限 10 MB。 |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.6v` | [GLM-4.6V 官方文档](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-4.6v)给出 `/chat/completions`、Bearer Key、图片内容块和流式示例；FAQ 确认 GLM-4V 系列支持 Base64。 |
| 豆包 | `https://ark.cn-beijing.volces.com/api/v3` | `doubao-seed-2-0-pro-260215` | [火山方舟 ChatCompletions API](https://api.volcengine.com/api-docs/view?action=ChatCompletions&serviceCode=ark&version=2024-01-01)使用 Bearer Key、`image_url` 与流式响应；模型 ID 允许用户按账号可用范围修改。 |
| Kimi | `https://api.moonshot.cn/v1` | `kimi-k2.6` | [Kimi 视觉模型文档](https://platform.kimi.com/docs/guide/use-kimi-vision-model)明确支持 Base64 图片、Chat Completions 和流式输出；URL 图片支持限制不影响本项目的 Data URL 方案。 |

MiniMax 补充证据来自用户提供的本地官方文档快照：

- `/Users/yyj/.codex/attachments/3b704703-8eac-40e6-b90e-2a3274a12dcb/pasted-text.txt`：OpenAI 兼容、多模态和流式说明。
- `/Users/yyj/.codex/attachments/4c0c08b3-0938-4b0b-8211-00450605c368/pasted-text.txt`：Anthropic 兼容说明，用于确认失败来自 SDK Header/CORS 而不是 M3 缺少视觉能力。

## CORS Preflight Evidence

以 `Origin: https://vision-model-arena.vercel.app`、method `POST`、request headers `authorization,content-type` 在 2026-08-22 对五个完整 Chat Completions endpoint 执行只读 `OPTIONS`：

| Platform | Result |
| --- | --- |
| 通义千问 | `200`，`Access-Control-Allow-Origin: *`，允许 Authorization、Content-Type |
| MiniMax | `200`，回显 Origin，允许 Authorization、Content-Type |
| 智谱 GLM | `200`，回显 Origin，允许 POST、Authorization、Content-Type |
| 豆包 | `200`，回显 Origin，允许 POST、Authorization、Content-Type |
| Kimi | `204`，回显 Origin，允许 POST、Authorization、Content-Type |

这是时间点证据，不是平台永久承诺。真实 POST 还受 API Key、账号地域、模型权限、余额、内容策略和服务变更影响。因此自动化测试只使用拦截 fixture；真实 Key 冒烟测试不属于本任务的默认执行范围。

## Common Request Contract

```json
{
  "model": "<user-editable-model-id>",
  "stream": true,
  "max_tokens": 4096,
  "messages": [
    {
      "role": "user",
      "content": [
        { "type": "text", "text": "<prompt>" },
        { "type": "image_url", "image_url": { "url": "data:image/png;base64,..." } }
      ]
    }
  ]
}
```

解析共同字段：

- `choices[0].delta.content`：可见回答文本；忽略推理专用字段。
- `choices[0].finish_reason`：完成或截断原因。
- `usage.prompt_tokens` / `usage.completion_tokens`：平台返回时映射；缺失时保持 `null`。
- `data: [DONE]`：标准流结束标识。

## Provider Differences Kept Out of the UI

- 模型 ID 和可用版本会随账号/地域变化，因此预设只提供建议值且保持可编辑。
- Qwen 工作空间和地域可能需要不同域名，用户可修改 Base URL。
- MiniMax M3 支持 `max_tokens`，无需为首期增加专属生成参数 UI。
- GLM、豆包和 Kimi 的思考控制参数不属于图片对比的共同最小契约，首期使用平台默认值。
- usage 并非每个平台/流都保证返回；现有 UI 已支持 Token 不可用状态。
