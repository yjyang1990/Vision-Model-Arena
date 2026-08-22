# Implementation Plan: 国内模型官方 API 直连

## Preconditions Before Start

- 用户已确认首期平台范围。
- `prd.md`、`design.md` 与本文件通过最终计划评审。
- 用户在最终摘要之后再次明确批准实施。
- Phase 2 先加载 `trellis-before-dev`；本任务采用 Codex inline，不调度实现子代理。
- 编辑现有 function/class/method 前逐个运行 GitNexus upstream impact，并向用户报告 blast radius；HIGH/CRITICAL 必须先警告。

## Ordered Checklist

### 1. Provider domain and preset table

- 扩展 `ProviderKind` Zod 枚举，保持 `openai`、`anthropic` 兼容。
- 新增静态 provider definitions：分组、标签、Base URL、推荐视觉模型 ID、协议映射和 icon 元数据。
- 更新默认配置和测试 factory 的类型覆盖，确认不改变现有默认记录行为。
- 增加 provider schema/preset 单元测试。

### 2. Native OpenAI Chat adapter

- 新增安全的 Chat endpoint 解析 helper。
- 新增 HTTP error body 提取与带 status 的内部错误类型。
- 新增基于 Zod 的 Chat SSE chunk schema和增量 parser。
- 实现原生 `fetch` request、stream normalization 和 `testConnection`。
- 将 qwen、minimax、zhipu、doubao、kimi、openai-chat 映射到同一 adapter 实例。
- 保持 OpenAI Responses 和 Anthropic Messages adapter 不变。

### 3. Configuration UI and provider identity

- 配置表单 schema 接受新增 provider。
- 服务商 select 增加国内/国际/自定义分组。
- 实现用户主动切换 provider 时的预设填充、Origin 比较、旧 Key 清除和测试状态失效。
- 保证打开/切换现有配置时不会被 preset effect 自动覆盖。
- 扩展 ProviderIcon，使 Arena、配置和历史可区分新增平台。

### 4. Persistence and compatibility

- 验证旧 IndexedDB v1 的 OpenAI/Anthropic 配置无需迁移即可读取。
- 验证新增 provider 配置的明文保存、搜索、启停、删除和连接状态失效。
- 检查历史 allowlist 投影只增加非敏感 provider 标识，不包含 Key 或图片。
- 不改变数据库版本、store 或索引。

### 5. Automated tests

- Provider contract fixtures 覆盖标准增量、MiniMax 累计文本、跨字节分块、CRLF、usage、finish、DONE 和错误矩阵。
- 断言 Chat 请求 Header 白名单、同一 Data URL/提示词和完整 endpoint 处理。
- Storage/unit 覆盖旧配置、新 provider 和 connection-contract 失效。
- Playwright config 覆盖五个预设、Origin 切换清 Key、可点击测试与 mock 返回。
- Playwright arena 覆盖两个国内平台并发、稳定卡片顺序和单失败隔离。
- 所有测试请求必须被本地 fixture 拦截；不得访问真实模型服务。

### 6. Documentation and release boundary

- README 更新支持平台、浏览器 CORS 条件和可编辑模型 ID说明。
- frontend provider/state spec 更新新的 Chat adapter 与 Header 安全契约；backend spec 继续声明无代理。
- 检查 Vercel 配置和产物仍为静态站点。

## Validation Commands

```bash
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
npm run test:e2e
git diff --check
```

在提交前：

```bash
node .gitnexus/run.cjs detect-changes --repo Vision-Model-Arena --scope compare --base-ref main
```

若 CLI 参数与当前版本不同，先运行 `detect-changes --help`，使用等价的 compare/main 检查。

## Risky Files and Rollback Points

| Area | Risk | Rollback point |
| --- | --- | --- |
| `src/core/model-config.ts` | Provider union 扩展影响 snapshot、storage、UI 类型 | 完成 schema + unit 后单独核验 |
| `src/features/model-config/ModelConfigSheet.tsx` | 切换 provider 可能误清/误发旧 Key | 完成表单回归与 E2E 后再进入 Arena 改动 |
| `src/infrastructure/providers/openai-chat-adapter.ts` | SSE 分块/终态错误会重复或丢失输出 | 契约矩阵全部通过后接 registry |
| `src/infrastructure/providers/registry.ts` | 错误映射会影响正式运行与连接测试 | 显式映射并验证每个 provider ID |
| history snapshot/icon | 旧记录可能缺少新表现信息 | 不改变旧 provider 值；fallback 渲染 |

## Completion Review

- 逐条对照 PRD acceptance criteria，记录未完成项。
- 运行 GitNexus `detect_changes`，确认只影响 provider 配置、适配器、相关 UI/测试/文档流程。
- 使用 `trellis-check` 做独立质量核验。
- 根据 `trellis-update-spec` 判断并写入可执行规范更新。
- 未经单独授权不 push、不部署、不使用真实 API Key；本地通过不等于真实供应商冒烟已完成。
