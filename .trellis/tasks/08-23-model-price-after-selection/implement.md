# Implementation Plan: 模型价格仅随所选模型填充

## Preconditions

- 用户已确认产品意图：切换平台不自动选择默认模型或填价，价格只随明确选择/输入的精确模型出现。
- 开始编辑前，对 `applyProviderPreset` 和 `ModelConfigSheet` 执行 GitNexus upstream impact，并在 HIGH/CRITICAL 时先报告风险。
- 本任务采用 Codex inline 流程，不调度子代理。

## Ordered Checklist

1. 在 `ModelConfigSheet.applyProviderPreset()` 中保留平台、端点、显示名称、视觉能力、API Key 与连接状态转换。
2. 将平台切换后的 `modelId` 设置为空，计算新平台空模型 binding 并更新 baseline。
3. 同步清空官方/自定义价格状态，确保渲染期间不存在旧价或平台默认模型价。
4. 更新 Testing Library 用例：平台切换后先断言空模型/未配置，再依次选择两个 Qwen 模型并验证各自精确价格。
5. 更新 Playwright 国内平台流程：每次平台切换先断言模型和价格为空，再显式选择对应模型；MiniMax 连接测试在选择模型后执行。
6. 运行 focused tests，修复测试隔离中配置面板异步打开的竞态断言（只调整等待方式，不改变产品行为）。
7. 按 `trellis-break-loop` 将父级 preset 与依赖选择/派生状态的原子清理规则写入 frontend state-management spec；若项目不存在模板源目录，记录无需同步而不创建伪模板。
8. 使用 `trellis-check` 执行完整质量门：typecheck、lint、coverage、build、verify:dist、Playwright 和 `git diff --check`。
9. 提交前运行 GitNexus `detect-changes --scope compare --base-ref main`，确认影响仅限配置表单、回归测试和规范。
10. 完成 Phase 3.4 提交，再运行 `trellis-finish-work` 归档任务和记录日志。

## Validation Commands

```bash
npm test -- --run tests/unit/app.test.tsx
npx playwright test tests/e2e/config.spec.ts
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
npm run test:e2e
git diff --check
node .gitnexus/run.cjs detect-changes --scope compare --base-ref main --repo Vision-Model-Arena
```

## Expected Files

- `src/features/model-config/ModelConfigSheet.tsx`
- `tests/unit/app.test.tsx`
- `tests/e2e/config.spec.ts`
- `.trellis/spec/frontend/state-management.md`
- 本任务的 Trellis artifacts

## Implementation Result (2026-08-24)

- `applyProviderPreset()` 现在应用平台上下文后清空模型 ID，并同步把价格状态和 binding baseline 归零；平台 preset 不再替用户选择模型。
- 精确模型选择/输入继续复用原 matcher；Qwen `qwen3-vl-plus` 为 CNY 1/10，`qwen3-vl-flash` 为 CNY 0.15/1.5，单位均为每 1M Tokens。
- 国内平台 E2E 先断言切换后的空模型/未配置价格，再显式选择模型；MiniMax 连接请求仍使用 `MiniMax-M3` 且 Header allowlist 不回归。
- `bug-analysis.md` 记录根因；frontend state-management spec 新增父级 preset 清理用户所有子级选择的可执行约定。项目没有 `src/templates/markdown/spec/`，因此无模板副本可同步。

### Verification evidence

- `npm ci`：通过；311 个依赖包安装完成，仅有 `whatwg-encoding` 既有弃用提示。
- `npm run typecheck`：通过。
- `npm run lint`：通过，0 warnings。
- `npm run test:coverage`：9 个文件、66 项测试通过；statements 72.12%。
- `npm run build`：通过；仅有 Anthropic SDK 的既有 browser externalize 提示。
- `npm run verify:dist`：通过。
- `npm run test:e2e`：首次干净安装并发启动时 1 个既有 Arena 页面遇到一次 Vite 预构建错误；单独完整复跑 21/21 通过，新价格用例两轮均通过。
- `git diff --check`：通过。

### Scope review

- 产品代码只修改配置表单的平台切换函数；没有改官方目录、价格数值、provider presets、repository、数据库、成本公式或 adapters。
- 任务已完成本地验证，等待 GitNexus `detect_changes` 与 Phase 3.4 提交。
