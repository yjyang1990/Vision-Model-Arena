# 视觉模型竞技场

一个个人使用的纯前端视觉模型对比工具。浏览器把同一张图片和同一条提示词直接发送到用户配置的官方模型端点，并并排展示流式输出和客户端观测指标。

## 支持的平台

- 国内官方直连：通义千问、MiniMax、智谱 GLM、豆包、Kimi、DeepSeek。
- 国际官方直连：OpenAI Responses、Anthropic Messages。
- 自定义端点：OpenAI Chat Completions 兼容接口。

国内平台通过浏览器原生 `fetch` 调用官方 OpenAI 兼容接口，只发送 Authorization 和 Content-Type 标准 Header。平台预设会填入官方 Base URL 和建议视觉模型 ID，二者都可以按账号地域和模型权限修改。DeepSeek 默认使用官方实验性视觉模型 `deepseek-v4-flash-vision-exp`。

## 本地运行

要求 Node.js 22。

```bash
npm ci
npm run dev
```

质量检查：

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run verify:dist
npm run test:e2e
```

## 数据边界

- 图片仅存在于当前页面内存，并直接发送到选择的模型端点。本应用不上传或保存图片。
- 模型配置和 API Key 以普通字段保存在当前站点 Origin 的 IndexedDB。
- 历史只保存最近 100 次非图片结果，不包含图片、Base64 或 API Key。
- 所有端点必须允许当前页面 Origin、鉴权 Header 和流式响应通过浏览器 CORS；前端无法修复供应商拒绝的预检请求。
- Preview 与 Production 是不同 Origin，各自拥有独立的 IndexedDB。

## Vercel Hobby

本项目只生成 `dist` 静态资源，不创建 Function、数据库或对象存储。将个人 GitHub 仓库导入 Vercel 后使用以下设置：

- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- 不配置 API Key 环境变量

`main` 可作为 Production 分支，Pull Request 自动生成 Preview。模型供应商费用由用户自己的供应商账户承担。
