# 单图多模型视觉竞技场 — 实施计划

## 1. 状态与启动条件

- 当前状态：本地实现与自动化验收完成；GitHub push、PR、Vercel Preview/Production 和真实 Key 烟测待单独授权。
- 权威输入：[prd.md](prd.md) 与 [design.md](design.md)。
- 只有用户在最终规划摘要之后明确批准，才运行 `task.py start`、创建产品代码或部署。
- 本任务采用当前会话内联实施，不派发子代理；因此 `implement.jsonl`/`check.jsonl` 的分派清单门槛不适用。
- 实施前必须运行 `trellis-before-dev`，读取/补齐当前项目实际适用的 frontend/backend/spec 指引。

### 本地实施证据（2026-08-21）

| 范围 | 状态 | 证据 |
| --- | --- | --- |
| Phase 0–6 | 已完成 | Vite/React 静态 SPA、领域状态机、IndexedDB、Provider、编排、参考图 UI、历史与配置抽屉 |
| Phase 7 静态边界 | 已完成 | `vercel.json`、CSP/安全 Header、无 Source Map/Function、`verify:dist` 通过 |
| 自动化 | 已完成 | 6 个 Vitest 文件共 21 项测试；9 项 Chromium E2E；五档视口；0 个生产依赖漏洞 |
| 设计终验 | 已完成 | 生产构建在 1536×1024 下完成主页面与配置抽屉截图对照 |
| 发布 | 待授权 | 未 commit、push、建 PR、导入 Vercel 或使用真实供应商 Key |

下面的逐 Phase 清单保留为原实施分解；本节是当前执行状态的权威记录。

## 2. 实施前检查

- [ ] 确认用户已明确回复批准最终规划。
- [ ] 记录 `git status --short`，保留用户现有 `.codex/` 删除等无关改动，不恢复、不覆盖、不提交。
- [ ] 运行 Trellis 任务启动命令并按输出进入 `codex/vision-model-arena` 分支；若工作流创建其他合规分支，以 Trellis 输出为准。
- [ ] 确认 Node.js 当前 LTS 与 npm 可用；把实际版本写入 `engines`/开发说明。
- [ ] 检查 Git remote。当前无 remote 时先完成本地实现；连接用户个人 GitHub 仓库属于发布步骤，不能猜测仓库 URL。
- [ ] 检查 GitNexus 索引状态。绿地初始没有产品符号；产品骨架建立后运行 `node .gitnexus/run.cjs analyze` 刷新索引。
- [ ] 后续修改任何已存在函数、类或方法前，遵循 AGENTS.md 运行 upstream impact；若返回 HIGH/CRITICAL，先向用户报告再改。

## 3. Phase 0 — 静态项目骨架

目标：得到不含业务实现的可构建 Vite React TypeScript 静态项目。

- [ ] 创建 npm/Vite React TypeScript 清单和基础目录，不覆盖 `.trellis/`、`.agents/` 或用户无关改动。
- [ ] 锁定运行依赖：React、React Router、Zod、React Hook Form、官方 OpenAI/Anthropic SDK，以及实现所需的最小 UI 工具。
- [ ] 锁定开发依赖：TypeScript、Vite、ESLint、Vitest、Testing Library、Playwright、jsdom 和必要类型。
- [ ] 配置严格 TypeScript：`strict`、noUncheckedIndexedAccess、exactOptionalPropertyTypes 等与依赖兼容的检查。
- [ ] 配置脚本：`dev`、`build`、`preview`、`typecheck`、`lint`、`test`、`test:coverage`、`test:e2e`。
- [ ] 配置 Tailwind 与语义 Token，复制所需 shadcn/ui 基础组件源码；不一次性导入整个组件库。
- [ ] 配置 BrowserRouter 与占位路由 `/`、`/history`、`/history/:runId`。
- [ ] 添加 `vercel.json` 的 SPA rewrite 和静态安全 Header，不添加 Functions。
- [ ] 添加 `.gitignore`，确保 `.env*`、构建物、覆盖率、Playwright 产物和本地测试 Key 不进入 Git。
- [ ] 添加最小 README：本地启动、纯前端边界、Vercel 构建命令和 CORS 限制。
- [ ] 建立 GitHub Actions 质量流水线，仅运行 npm 校验，不使用任何真实供应商 Key。

验证：

```bash
npm install
npm run typecheck
npm run lint
npm run test
npm run build
```

预期：`dist/` 只有静态资源，无 Vercel Function 输出；首页和三个路由可加载。

## 4. Phase 1 — 核心合同与状态机

目标：先用纯 TypeScript 固化领域状态，再接 SDK/UI/IndexedDB。

- [ ] 定义 `ProviderKind`、`ModelConfig`、`NonSecretModelSnapshot`、`ArenaRunSnapshot`、`ModelResultState`、`NormalizedModelEvent` 和安全错误类型。
- [ ] 定义三个版本化提示词预设，默认开放式理解；预设函数只返回可见文本。
- [ ] 实现 `toNonSecretModelSnapshot`，用白名单构造对象而不是删除 `apiKey`，防止以后新增敏感字段时遗漏。
- [ ] 实现结果卡状态机和 arena reducer，拒绝非法终态回退、终态后 delta 和未知模型事件。
- [ ] 实现 TTFT/total 计算、usage 可空归一化及版本化费用计算。
- [ ] 实现 attempt/retry 合同；重试引用原运行快照，不读取当前编辑后的提示词/配置。
- [ ] 添加纯单元测试覆盖所有状态迁移、完成顺序、失败隔离、费用不可用和快照去密钥。

关键测试：

- 多个模型事件乱序到达时卡片 ordinal 不变。
- 单模型失败不改变兄弟状态。
- `apiKey` 不能出现在任何 run/result/evaluation 序列化输出。
- 无 usage/价格时不产生 `0` 或伪费用。

## 5. Phase 2 — IndexedDB Repository

目标：完成配置明文持久化、非图片历史和最近 100 次保留策略。

- [ ] 实现原生 IndexedDB Promise 封装、数据库打开、版本 1 对象存储和索引。
- [ ] 实现 `ModelConfigRepository` CRUD、启停、Origin 变化清 Key、连接状态更新和删除确认所需接口。
- [ ] 明确允许 `modelConfigs.apiKey` 明文字段；所有 Repository 调试辅助函数必须返回脱敏 DTO。
- [ ] 实现 `HistoryRepository.saveRun`，写入 run/results/evaluations 并按 `(createdAt, id)` 只保留最新 100 次。
- [ ] 实现关联 prune、启动幂等 prune、历史列表分页/读取、评价更新和 `clearHistory`。
- [ ] 实现 `clearAllLocalData`，与只清历史操作使用不同接口和不同确认文案。
- [ ] 实现不含 Key/图片的 JSON 历史导出；不实现配置/凭据导出。
- [ ] 用 fake IndexedDB 或真实浏览器测试事务、刷新恢复、第 101 次删除最旧记录、清历史保留模型配置、模型删除不破坏历史快照。

风险点：

- IndexedDB upgrade transaction 失败不能自动删除数据库。
- 时间相同的记录用 `id` 作为稳定次序，避免 prune 非确定。
- 关联删除必须覆盖 results/evaluations，避免孤儿记录。
- 任何 `console.log(config)`、错误追踪或测试 snapshot 都可能泄露明文 Key，必须禁止。

## 6. Phase 3 — 图片与 Endpoint 策略

目标：保证输入只编码一次、端点 Origin 可见且不会把旧 Key 发到新 Origin。

- [ ] 实现 JPEG/PNG/WebP magic-byte、MIME、5 MB 和可解码性校验。
- [ ] 实现 Object URL 生命周期，替换、移除、卸载时回收。
- [ ] 实现一次性 Base64 转换，返回 OpenAI Data URL 与 Anthropic payload 视图；使用 spy 测试每次运行只读取一次文件。
- [ ] 使用 Web Crypto SHA-256 或等价浏览器原语计算不可逆图片指纹，但不持久化图片、文件路径或 Base64。
- [ ] 实现 Base URL parser：HTTPS、无用户信息/fragment、规范化 Origin、只移除尾部斜杠。
- [ ] 实现 Origin 变更流程：先清 Key/连接状态，再允许保存；路径变更保留 Key 但标记需重测。
- [ ] 实现错误分类器：供应商正文明确拒绝 CORS 时为 `cors_blocked`；所有无 Response 的浏览器失败为 `cors_or_network`，不伪造精确原因。

## 7. Phase 4 — OpenAI/Anthropic 适配器

目标：通过自有合同封装官方 SDK，真实支持图片、流、usage、取消和自定义 Base URL。

- [ ] 创建 `VisionProviderAdapter` registry，仅接受 `openai`/`anthropic`。
- [ ] OpenAI：`dangerouslyAllowBrowser: true`、`maxRetries: 0`、自定义 `baseURL`，Responses API `input_image` 使用共享 Data URL。
- [ ] Anthropic：`dangerouslyAllowBrowser: true`、`maxRetries: 0`、自定义 `baseURL`，Messages 图片块使用共享 payload/media type，并确认直接浏览器访问 Header。
- [ ] 两个适配器都接收外部 `AbortSignal`，不拥有业务超时和重试策略。
- [ ] 映射 text delta、usage、finish reason、terminal/error events；Anthropic 流 usage 按累计语义处理，不能重复相加。
- [ ] 创建极小测试 PNG 和固定短提示词，连接测试走同一适配器路径。
- [ ] 所有错误先清洗再离开适配器；SDK 对象、请求体和 Header 不进入日志。
- [ ] 使用本地 SSE fixtures 覆盖正常、分块边界、畸形 JSON、供应商错误、取消、无 usage 和流中断。

不要在 CI 调用真实模型。真实端点只在部署烟测中由用户手工触发。

## 8. Phase 5 — 浏览器编排器

目标：把单图、统一提示词和多个适配器组织成独立失败的并发运行。

- [ ] 实现 `ArenaOrchestrator.start`：输入校验、不可变快照、固定 ordinal 和 per-model controller/timer。
- [ ] 在同一调度阶段启动全部适配器，并以 `Promise.allSettled` 等待终态。
- [ ] 使用 `performance.now()` 记录 start、首个非空 delta 和终态；统一标记客户端观测。
- [ ] 实现 cancel all、单卡 cancel、90 秒默认超时及页面卸载清理。
- [ ] 实现单模型 retry，新 attempt 复用内存中的原图/提示词/模型快照；刷新后的历史因无原图不能重试。
- [ ] 流式 delta 写入无损缓冲，UI 更新节流；最终完成时强制 flush。
- [ ] 终态生成非敏感持久化 projection，交给 HistoryRepository 并触发 100 条 prune。
- [ ] 编排测试覆盖启动近同时、失败隔离、取消、超时、乱序完成、重试与历史保存失败。

如果历史写入失败，已完成模型结果仍保留在当前页面，并显示“本地历史保存失败”；不得把模型运行改判为失败。

## 9. Phase 6 — UI 实现

目标：把参考设计转成通用图片理解工作台，并覆盖完整状态而非静态样稿。

### 9.1 AppShell 与主页面

- [ ] 实现无头像/账号入口的 TopBar：产品标识、历史、模型配置。
- [ ] 实现上传/拖拽、预览、替换、移除、校验错误和预计多模型上行体积提示。
- [ ] 实现预设选择、脏提示词覆盖确认、共享提示词和模型多选。
- [ ] 实现运行工具栏：选择/运行/成功/失败计数，开始、取消全部、清除当前运行。
- [ ] 实现固定顺序结果网格和所有卡片状态：idle/queued/connecting/streaming/succeeded/failed/timed_out/cancelled。
- [ ] 实现 TTFT、总耗时、usage、费用不可用、复制、取消、重试和人工评价。

### 9.2 模型配置 Sheet

- [ ] 桌面为列表 + 表单侧 Sheet，窄屏为全屏；列表支持搜索、启停和状态。
- [ ] 表单字段：provider、display name、Base URL、API Key、model ID、vision、可选 pricing。
- [ ] API Key 使用普通 password input，默认掩码、可显隐；不增加可信设备或明文持久化提示。
- [ ] 显示规范化目标 Origin；Origin 变化时只提示旧 Key 已清除和需要重新输入。
- [ ] 保存与连接测试使用独立 loading/success/error 状态。
- [ ] 删除使用明确确认；不提供保险箱、锁定、加密或凭据导出 UI。

### 9.3 历史

- [ ] 列表展示最近 100 次的时间、提示词摘要、模型数和成功/失败汇总。
- [ ] 详情重建非图片结果卡，展示“原图未保留”，不显示损坏缩略图。
- [ ] 评价编辑只更新 evaluation，不改变供应商原始输出。
- [ ] 一键清空带确认，成功后模型配置仍在；提供不含 Key/图片的 JSON 导出。

### 9.4 可用性与响应式

- [ ] 所有字段有持久 label，错误关联到字段，焦点/键盘路径完整。
- [ ] 状态由图标 + 文本表达，不只用颜色；触控目标至少 44×44px。
- [ ] 流式 `aria-live` 摘要节流，尊重 `prefers-reduced-motion`。
- [ ] 在 375、768、1024、1440、1536×1024 进行截图/人工核验。

## 10. Phase 7 — 静态安全边界与部署

- [ ] 配置 CSP、Referrer-Policy、X-Content-Type-Options、frame 限制和 Permissions-Policy。
- [ ] `script-src` 只允许自托管产物；不加入分析、广告、Tag Manager 或远程运行时脚本。
- [ ] 为自定义端点配置 HTTPS `connect-src`，开发环境单独允许本地 Provider mock。
- [ ] Provider 输出按纯文本渲染；生产 Source Map 默认关闭。
- [ ] 构建后扫描 `dist` 中的测试 Key/Secret pattern，扫描失败即阻断。
- [ ] 验证 `vercel build` 或等价 Vercel 构建只输出静态资源且没有 Function。
- [ ] 连接用户个人 GitHub 仓库并推送实施分支；不得覆盖不相关 remote/branch。
- [ ] 创建 PR，等待质量检查，通过后由用户决定合并 `main`。
- [ ] 在 Vercel 导入 GitHub 项目：Framework=Vite、Build=`npm run build`、Output=`dist`，不配置 API Key 环境变量。
- [ ] 用 Preview 验证静态路由和 mock；合并后在 Production 重新录入配置，因为 Preview/Production IndexedDB 不共享。
- [ ] 用户使用自己的 Key 完成至少一个真实端点烟测，并确认 CORS 行为。

## 11. 质量门槛与命令

每个 Phase 保持对应测试绿色；最终至少执行：

```bash
npm ci
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run test:e2e
git diff --check
```

构建后检查：

```bash
rg -n "sk-[A-Za-z0-9_-]{10,}|x-api-key|apiKey.*=" dist
```

该正则只作为辅助，不能替代用已知测试 Key 精确扫描。测试必须断言：

- Base64 转换每次运行调用一次。
- 相同提示词/图片发送到全部模型。
- 第 101 次历史写入删除最旧 run 和关联记录。
- `clearHistory` 保留 `modelConfigs`。
- Key 只存在于 IndexedDB 模型记录和 outbound Provider Header。
- 一个模型 CORS/超时/失败不阻塞其他模型。
- 完成顺序不改变卡片顺序。
- `dist`、URL、日志、错误、历史和导出不含 Key。

## 12. GitNexus 与提交前检查

- [ ] 骨架和核心符号建立后刷新 GitNexus 索引。
- [ ] 修改任何已有函数/类/方法前运行 upstream impact，并记录 blast radius；HIGH/CRITICAL 先报告用户。
- [ ] 提交前运行 `detect_changes({scope: "compare", base_ref: "main"})`，确认只影响本产品预期模块/流程。
- [ ] 再次检查 `git status`，排除用户原有 `.codex/` 删除或其他无关文件。
- [ ] 不在未授权情况下 commit、push、合并或部署 Production；每一步遵循用户后续明确授权范围。

## 13. 风险文件与回滚点

| 区域 | 风险 | 回滚策略 |
| --- | --- | --- |
| IndexedDB migrations | 错误升级可能让配置不可读 | 版本化/添加式迁移；失败不自动删除；提供用户确认清理 |
| ModelConfig serialization | 明文 Key 可能泄漏到历史/日志 | 白名单 `NonSecretModelSnapshot`；测试精确扫描已知 Key |
| Provider stream adapters | 事件漏/重复导致文本或 usage 错误 | 官方 SDK + 固定合同 fixtures；适配器独立回滚 |
| Arena reducer/orchestrator | 乱序/终态竞争 | 纯函数状态机测试；按 Phase 单独提交便于回滚 |
| CSP/connect-src | 过严阻断自定义端点，过宽降低限制 | 保持脚本 self-only；仅 connect 允许 HTTPS；Preview 验证 |
| IndexedDB v1 data | 静态部署回滚后 Schema 不兼容 | 首版无旧数据迁移；后续至少一版向后读取 |
| Vercel/GitHub | 错误分支或环境发布 | PR Preview 先验；Production 只从 `main`；回退到上一已知提交重新部署 |

## 14. Definition of Done

- [ ] PRD AC-001 至 AC-015 均有自动化或明确人工验证证据。
- [ ] `design.md` 的架构边界和数据合同与实现一致。
- [ ] 所有质量命令通过，未忽略失败测试或类型错误。
- [ ] GitNexus detect changes 与 Git diff 只包含预期范围。
- [ ] Vercel Production 为纯静态部署，Hobby 无付费依赖。
- [ ] 用户在 Production 用自身配置完成真实多模型图片比较。
- [ ] README 说明 CORS、数据本地性、历史 100 次、图片不保存和 GitHub/Vercel 发布方式。
