# DeepSeek 官方视觉兼容性（2026-08-22）

## 官方接口

- [DeepSeek Vision](https://api-docs.deepseek.com/guides/vision/)：`deepseek-v4-flash-vision-exp` 接受图片和文本；OpenAI Chat Completions 使用 `image_url`，支持 Base64 Data URL。
- [Your First API Call](https://api-docs.deepseek.com/quick_start/pricing)：官方 OpenAI Base URL 为 `https://api.deepseek.com`，并将 `deepseek-v4-flash-vision-exp` 列为实验性视觉模型。
- 图片限制与当前项目兼容：JPEG、PNG、GIF、WebP；Base64/URL 单图最大 32 MiB，请求体最大 48 MiB。项目自身仍保持 5 MB 上限。
- 只有 `deepseek-v4-flash-vision-exp` 接受图片，普通 V4 模型传图会返回 400；因此 preset 不使用文本模型 ID。
- 官方流式连接可能发送 `: keep-alive` SSE 注释；现有 Chat parser 只消费 `data:` 行，天然忽略该帧。

## 浏览器 CORS 实测

以 `Origin: https://vision-model-arena.vercel.app`、method `POST`、request headers `authorization,content-type` 对 `https://api.deepseek.com/chat/completions` 执行只读 OPTIONS：

```text
HTTP/2 200
access-control-allow-methods: POST
access-control-allow-headers: authorization,content-type
access-control-allow-origin: https://vision-model-arena.vercel.app
```

结论：当前官方端点可沿用纯浏览器原生 fetch 方案，但供应商未来仍可能调整 CORS 策略。
