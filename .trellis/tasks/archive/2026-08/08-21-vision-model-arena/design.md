# 单图多模型视觉竞技场 — 技术设计

## 1. 设计状态

- 状态：MVP 已按本文完成本地实现与自动化验收；GitHub/Vercel 发布和真实 Key 烟测待单独授权。
- 需求来源：[prd.md](prd.md)
- 技术证据：[research/static-frontend-architecture.md](research/static-frontend-architecture.md)
- 供应商合同：[research/provider-api-contracts.md](research/provider-api-contracts.md)
- 本文是实施阶段的权威技术边界；已废弃的 Electron 与 Vercel 全栈研究不能覆盖本文。

## 2. 架构结论

产品是 Vercel 托管的纯静态 SPA。Vercel 只分发构建产物，所有图片处理、配置持久化、模型请求、流式归一化、计时和历史管理均发生在浏览器。

```text
GitHub main
  └─ Vercel build: Vite -> dist/
       └─ Vercel CDN serves HTML/CSS/JS

Browser
  ├─ React UI + useReducer state
  ├─ Image File/ObjectURL/Base64 snapshot (memory)
  ├─ model configs incl. plaintext apiKey (IndexedDB)
  ├─ newest 100 non-image run histories (IndexedDB)
  └─ provider adapters
       ├─ OpenAI Responses API over HTTPS/SSE
       └─ Anthropic Messages API over HTTPS/SSE
```

明确不创建 Next.js、Route Handler、Vercel Function、AI Gateway、数据库服务、对象存储、认证服务或后台任务。

## 3. 技术栈

| 领域 | 选择 | 约束 |
| --- | --- | --- |
| 构建/框架 | Vite + React + TypeScript | 使用实现时的稳定版本并锁定 lockfile；只产出静态 `dist` |
| 路由 | React Router BrowserRouter | 主竞技场、历史列表和历史详情；Vercel 将非资源路由重写到 `index.html` |
| 样式/UI | Tailwind CSS + 选取的 shadcn/ui 源码组件 | 组件复制进项目并统一语义 Token，不引入第二套视觉系统 |
| 表单/校验 | React Hook Form + Zod | 表单、IndexedDB 读写边界和导入数据共用 Schema |
| 状态 | React `useReducer` + 特性 Hook | 不引入 Redux/Zustand；服务器状态库无必要 |
| Provider | 官方 `openai` 与 `@anthropic-ai/sdk` 浏览器支持，包裹在自有适配器中 | 显式允许浏览器、`maxRetries: 0`、禁用调试日志；精确版本在实现时锁定 |
| 持久化 | 原生 IndexedDB + 项目自有 Promise/Repository 封装 | `modelConfigs`、`runs`、`results`、`evaluations`；不把 IDB 类型泄漏到核心层 |
| 测试 | Vitest + React Testing Library + Playwright | 单元、Provider 合同、组件、浏览器网络和响应式验证 |
| 包管理 | npm | 与 Vercel 默认工作流一致，提交 `package-lock.json` |

模型输出先按转义后的纯文本和 `white-space: pre-wrap` 渲染。MVP 不解析 HTML，也不启用原始 Markdown HTML，避免引入不必要的 XSS 面。

## 4. 模块与依赖方向

```text
src/
├── app/                           # 路由、全局 Provider、AppShell
├── features/
│   ├── arena/                     # 输入、模型选择、结果网格、运行 Hook/Reducer
│   ├── model-config/              # 配置列表、编辑表单、连接测试
│   └── history/                   # 最近 100 次列表、详情、清空
├── core/
│   ├── arena/                     # 状态机、运行快照、编排合同
│   └── pricing/                   # 可选价格快照与费用计算
├── infrastructure/
│   ├── providers/                 # OpenAI/Anthropic 适配器
│   ├── storage/                   # IndexedDB 初始化、迁移、Repository
│   └── security/                  # Origin 规范化和跳转策略，不含凭据加密
├── components/ui/                 # 项目持有的基础组件
├── lib/                           # 图片、计时、SSE/错误等无 UI 工具
└── styles/                        # Token 与全局样式
tests/
├── contract/
└── e2e/
```

依赖规则：

```text
app/features -> core contracts <- infrastructure
app/features -> components/ui
infrastructure -> provider SDK / IndexedDB
core -X-> React / IndexedDB / provider SDK
```

- Provider 适配器不能直接读 IndexedDB。
- Repository 不能调用模型端点。
- `ArenaOrchestrator` 从 Repository 取得所选配置，把 API Key 作为短生命周期调用参数交给适配器，但持久化运行快照必须先剔除密钥。
- React 组件只通过特性 Hook/Repository 接口访问业务能力，不能直接拼供应商请求。

## 5. 核心合同

### 5.1 模型配置

```ts
type ProviderKind = 'openai' | 'anthropic';

interface ModelConfig {
  id: string;
  provider: ProviderKind;
  displayName: string;
  baseUrl: string;
  origin: string;
  apiKey: string;                 // 用户确认：IndexedDB 明文字段
  modelId: string;
  supportsVision: boolean;
  enabled: boolean;
  lastConnectionStatus: ConnectionStatus | null;
  lastTestedAt: string | null;
  pricing: PricingConfig | null;
  createdAt: string;
  updatedAt: string;
}
```

`pricing` 为可选高级字段：输入/输出每百万 Token 单价、币种和版本说明。字段缺失时不计算费用。

### 5.2 运行快照

```ts
interface ArenaRunSnapshot {
  runId: string;
  image: {
    mediaType: 'image/jpeg' | 'image/png' | 'image/webp';
    dataUrl: string;               // 仅内存
    base64Payload: string;         // 仅内存，与 dataUrl 同源
    fingerprint: string;
  };
  prompt: string;
  presetId: PromptPresetId;
  presetVersion: number;
  maxOutputTokens: number;
  models: NonSecretModelSnapshot[];
  startedAt: string;
}
```

`NonSecretModelSnapshot` 不含 `apiKey`。图片 Data URL/Base64 也不进入任何 IndexedDB 运行记录。

### 5.3 统一事件

```ts
type NormalizedModelEvent =
  | { type: 'model_started'; modelConfigId: string; atMs: number }
  | { type: 'model_text_delta'; modelConfigId: string; text: string; atMs: number }
  | { type: 'model_usage'; modelConfigId: string; inputTokens?: number; outputTokens?: number }
  | { type: 'model_completed'; modelConfigId: string; finishReason?: string; atMs: number }
  | { type: 'model_failed'; modelConfigId: string; error: SafeProviderError; atMs: number }
  | { type: 'model_timed_out'; modelConfigId: string; atMs: number }
  | { type: 'model_cancelled'; modelConfigId: string; atMs: number };
```

错误只保留分类、HTTP 状态（如安全）和已清洗消息；不得保留请求 Header、Key 或完整 SDK 请求对象。

### 5.4 适配器接口

```ts
interface VisionProviderAdapter {
  testConnection(input: ConnectionTestInput, signal: AbortSignal): Promise<ConnectionTestResult>;
  stream(input: ProviderRunInput, signal: AbortSignal): AsyncIterable<NormalizedModelEvent>;
}
```

适配器负责请求结构、鉴权 Header、流事件解析、usage 映射和供应商错误清洗；编排器负责并发、超时、取消、计时、重试和持久化。

## 6. Provider 设计

### 6.1 Base URL 合同

- OpenAI 默认值：`https://api.openai.com/v1`；SDK 在其后调用 `/responses`。
- Anthropic 默认值：`https://api.anthropic.com`；SDK 调用 `/v1/messages`。
- 只移除多余尾部 `/`，不猜测或自动补 `/v1`，避免破坏自定义网关路径。
- 仅允许 HTTPS、无嵌入用户名/密码、无 fragment。
- 保存时记录规范化 Origin。Origin 变化必须先删除旧 Key 和连接状态；路径变化保留 Key 但要求重新测试。
- 不跟随跨 Origin 重定向；浏览器/SDK 无法可靠暴露目标时将重定向视为端点错误。

### 6.2 连接测试

- 应用打包一个极小的本地测试 PNG 和固定短提示词。
- 测试通过与真实运行相同的图片请求、鉴权和流式解析路径执行。
- 只要端点成功接收图片并产生合法终态即可，不以具体文字内容作为断言。
- 分类：`connected | invalid_key | cors_blocked | cors_or_network | protocol_mismatch | model_unavailable | rate_limited | timeout`。
- 只有供应商响应正文明确报告 CORS 拒绝时使用 `cors_blocked`。浏览器对预检拦截、DNS、离线等情况通常只给无 Response 的 `TypeError`，统一使用 `cors_or_network`，UI 说明可能原因并允许重新测试。

### 6.3 运行与公平性

- 图片只读取/编码一次，并在同一轮共享不可变字符串快照。
- 所有模型使用相同提示词、输出 Token 上限和开始调度时点。
- SDK 自动重试关闭；用户重试是显式新 attempt。
- 每个模型一个 `AbortController` 与可配置超时，初始默认 90 秒。
- `Promise.allSettled` 保证一个模型失败不影响兄弟任务。
- TTFT 为第一次非空文本增量减去浏览器调度开始时间；总耗时为终态减去开始时间，均标注“客户端观测”。

## 7. 图片生命周期

1. 选择文件后验证 5 MB、MIME、magic bytes 和可解码性。
2. 使用 Object URL 预览；替换/移除时立即 `URL.revokeObjectURL`。
3. 开始运行时只调用一次 `arrayBuffer`/Data URL 转换，生成 OpenAI Data URL 和 Anthropic payload 视图。
4. 计算不可逆指纹用于历史辨识，不持久化文件名中的敏感路径信息。
5. 所有 attempt 终态或用户清除当前运行后释放 File/Object URL/Base64 引用。
6. 刷新页面后不能从历史重试，因为原图未保存；历史详情明确展示“原图未保留”。

## 8. IndexedDB 设计

数据库名建议 `vision-model-arena`，初始 Schema 版本为 1：

```text
modelConfigs keyPath=id
  indexes: provider, enabled, updatedAt

runs keyPath=id
  indexes: createdAt, status

results keyPath=id
  indexes: runId, [runId+ordinal]

evaluations keyPath=resultId
  indexes: runId, updatedAt
```

### 8.1 Repository 行为

- `ModelConfigRepository` 保存完整 `ModelConfig`，包括明文 `apiKey`。
- 所有日志/错误/导出先映射为 `NonSecretModelSnapshot`，禁止直接序列化 `ModelConfig`。
- `HistoryRepository.saveRun` 在一个完成链路中写入 run/results/evaluations，并按 `(createdAt, id)` 保留最新 100 个 run。
- 自动 prune 删除超额 run 及其 results/evaluations；应用启动完成 Schema 升级后再执行一次幂等 prune，修复异常关闭留下的超额记录。
- `clearHistory` 只清空 run/results/evaluations，不影响 `modelConfigs`。
- `clearAllLocalData` 需要独立的明确确认并删除数据库中的全部对象存储。

原生 IndexedDB 不保证跨多个 transaction 原子提交，因此 Repository 尽量在一个 readwrite transaction 内完成关联写入与 prune；无法同 transaction 完成的浏览器行为必须通过幂等启动清理恢复。

### 8.2 迁移与回滚

- Migration 只在 `onupgradeneeded` 中执行，步骤有明确版本号且可重复判断。
- 首个版本不导入旧应用数据。
- 后续 Schema 变更优先新增字段/索引，至少跨一个版本保留旧字段读取能力，保证回滚到前一静态部署仍能启动。
- 若升级失败，保留浏览器错误并提供“清除本地数据重新初始化”，但不能自动删除用户配置。

## 9. UI 结构与状态

### 9.1 页面结构

```text
AppShell
├── TopBar: 产品标识 / 历史 / 模型配置
├── ArenaPage
│   ├── ImageDropzone + Preview
│   ├── PromptPresetSelect + PromptTextarea
│   ├── ModelMultiSelect
│   ├── RunToolbar
│   └── ResultComparisonGrid -> ResultCard[]
├── HistoryPage -> 最近 100 次列表
├── HistoryDetailPage -> 非图片结果快照
└── ModelConfigSheet
    ├── searchable ModelList
    └── ModelEditorForm
```

### 9.2 卡片状态机

```text
idle -> queued -> connecting -> streaming
                         └────> succeeded | failed | timed_out | cancelled
```

- 完成顺序不能改变卡片顺序。
- retry 新建 attempt 但保持卡片位置与原运行快照。
- streaming 文本缓冲与 React 渲染分离，按帧/短间隔节流，最终文本不能丢 delta。
- `aria-live` 只播报节流后的状态摘要，不逐 Token 播报。

### 9.3 响应式布局

- `>= 1024px`：输入区 + 可横向扩展的结果列；结果卡最小可读宽度约 360px。
- `< 1024px`：配置 Sheet 全屏；结果采用单列或横向 snap，不压缩成不可读三列。
- 核验视口：375、768、1024、1440、1536×1024。
- API Key 是普通密码字段，默认掩码；不展示可信设备或明文持久化提示。

## 10. 静态部署与浏览器安全边界

- `main` -> Vercel Production；Pull Request -> Preview。
- Vite build command `npm run build`，输出 `dist`；不得生成任何 Function。
- `vercel.json` 只包含 SPA rewrite 与静态安全 Header。
- CSP 使用 self-hosted scripts/styles；由于支持运行时自定义端点，Production `connect-src` 允许 HTTPS 连接，UI 在请求前展示精确 Origin。
- 不加入第三方分析、广告、Tag Manager、远程运行时脚本或不必要 CDN。
- Provider 输出只按文本渲染，生产 Source Map 默认关闭。
- API Key 有意明文存在 IndexedDB，但不得出现在构建产物、URL、控制台、错误、历史或导出。
- Production 与 Preview IndexedDB 按 Origin 隔离；真实配置需要用户在目标 Origin 单独录入。

## 11. 重要取舍

| 决定 | 获得 | 代价 |
| --- | --- | --- |
| 纯前端直连 | Vercel Hobby 零后端、无图片中转 | Key 在浏览器；端点必须支持 CORS |
| Base64 内联 | 单图实现简单、公平共享同一字节 | 约 33% 体积膨胀，多模型重复上行 |
| IndexedDB 明文 Key | 无口令、刷新后自动恢复、实现简单 | 同源脚本/扩展/本机数据访问者可读取 |
| 最近 100 次文本历史 | 存储有界、规则简单 | 更老记录自动删除，原图不可恢复 |
| 官方 SDK + 自有适配器 | 协议/SSE 维护成本较低 | 包体增加，必须显式开启浏览器模式 |
| 客户端计时 | 无服务器也能比较同轮体验 | 包含本地网络和设备噪声，不是纯推理指标 |

## 12. 验证与发布门槛

- 单元：状态机、快照去密钥、Base64 只编码一次、Origin 变化清 Key、费用空值和保留 100 次。
- 合同：OpenAI/Anthropic 正常流、usage、明确 CORS 拒绝、无 Response 网络错误、畸形事件、中断与超时 fixtures。
- 组件：预设覆盖确认、配置 CRUD/掩码、固定卡序、历史清空、异常卡片。
- E2E：相同图片/提示词、多模型并发、CORS 错误隔离、取消/重试、刷新恢复 IndexedDB。
- 安全边界：`dist`、URL、日志、错误、历史与导出不含测试 Key；Key 只在指定 IDB 记录和 outbound Header 出现。
- 部署：Vercel Production/Preview 均为纯静态；Production 用真实用户配置完成一次 OpenAI/Anthropic 或兼容端点人工烟测。

任何一项失败都不能宣布 MVP 完成。
