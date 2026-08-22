# Implementation Plan: 模型官方默认价格与可编辑配置

## Preconditions Before Start

- `prd.md`、`design.md` 与本文件已完成最终计划评审。
- 用户在最终规划摘要之后另发消息明确批准实施。
- 获批后先运行 `task.py start` 并加载 `trellis-before-dev`；本任务采用 Codex inline，不调度实现子代理。
- 修改每个现有 function/class/method 前运行 GitNexus upstream impact，报告 direct callers、受影响流程和风险；HIGH/CRITICAL 必须先警告。
- 保留用户已有的 `AGENTS.md`、`CLAUDE.md` 修改及其它无关工作区变化。

## Ordered Checklist

### 1. Establish the pricing domain contract

- 在 `src/core/model-config.ts` 增加 `PricingSource` schema/type 和 `ModelConfig.pricingSource` 不变量。
- 更新默认配置、`ModelConfigDraft` 相关类型和测试 factory，使当前对象都显式携带来源。
- 保持 `PricingConfig` 与 `calculateCost()` 形状和公式不变。
- 先增加 schema 与默认配置 focused unit tests。

### 2. Add the versioned official model catalog

- 新增 `src/core/official-model-catalog.ts`，按 `research/compatible-model-catalog-2026-08-22.md` 录入 8 个 Provider、122 个精确模型 ID。
- 将可复用的价格、币种、核验日期、计费口径、来源 URL 与到期复核日定义为只读 price profile；alias/snapshot/model entry 通过 `priceProfileId` 精确引用，不在运行时推导。
- 实现 `matchOfficialModelPrice()`：只接受规范化官方 Base URL 和精确、大小写敏感的 model ID，为调用方返回价格副本及显示元数据。
- 实现 `listOfficialModelCandidates()`：只按 Provider 返回稳定排序的显示候选；`openai-chat` 无官方候选，候选列表不是白名单。
- 增加 manifest 不变量测试：总数 122、逐 Provider 33/13/53/1/7/10/4/1、binding 无重复、profile 引用/来源/版本合法，并逐 entry 校验价格清单。
- 增加匹配/不匹配矩阵、trailing-slash 规范化、alias/snapshot 精确匹配、返回副本、Qwen `qwen3.7-max` 反例和 GPT-5.6 Sol 复核日期测试。

### 3. Implement compatible repository reconciliation

- 对 `ModelConfigRepository.list/get` 增加遗留 persisted DTO 解析，允许来源字段缺失但不放宽当前保存 schema。
- 重写 `ensureDefaults()`：空库创建官方默认；非空库执行遗留补齐、官方价升级和不匹配清理。
- 在一个 transaction 中只写变化记录，保证重复 reload 幂等。
- 在 `save()` 统一规范化 endpoint，并强制 official/custom/null 三种状态不变量。
- 增加 fake-indexeddb 回归：遗留 null、遗留自定义、显式关闭、官方更新、自定义保留、未知模型和重复执行。

### 4. Add the searchable free-input selector and binding-aware form behavior

- 将 Model ID 纯文本框提取/升级为可编辑 combobox；官方 Provider 从 `listOfficialModelCandidates()` 获取候选，`openai-chat` 保持完全自由输入。
- 按 model ID、displayName、family 做大小写不敏感子串搜索；选择候选只写入其精确 ID，粘贴、blur 或 Tab 可保留目录外自由文本。
- 实现 ArrowUp/ArrowDown、Enter、Escape、Tab 和鼠标选择，补齐 combobox/listbox/option 的 ARIA 关系、可见 label、focus 与 44px target。
- 为候选展示 family、alias/snapshot 类型与简洁价格摘要，但不把未匹配自由文本伪装成官方候选。
- 扩展 `ModelConfigSheet` 表单值以携带 `pricingSource`，`toFormValues()` 和 `buildConfig()` 往返不丢失来源。
- 基于 provider + 规范化 Base URL + trim 模型 ID 建立 pricing binding key。
- 在切换编辑对象时先设置 baseline，避免 reset 覆盖已保存自定义价。
- provider/Base URL/model ID 实际变化时精确匹配 catalog entry 并加载 profile，否则清空；不跨 binding 携带旧自定义价。
- 价格字段手动编辑后标记为 `custom`；关闭后保存显式未配置；重新启用时按 binding 恢复官方价或进入自定义状态。
- 保持现有 connection-contract/key 清理行为独立且不回归。

### 5. Add source and estimate feedback to the sheet

- 价格摘要显示“官方默认”“自定义”“未配置”。
- 官方价显示核验日期与适用口径；自定义价保留用户版本输入。
- 增加简短估算声明，覆盖长上下文、缓存和峰谷限制。
- 复用现有 Tailwind/语义 token，保持 visible label、44px target、focus 与响应式布局。

### 6. Verify cost snapshots and historical compatibility

- 证明运行仍快照实际 `PricingConfig`，官方/自定义价格均走现有 `calculateCost()`。
- 验证当前配置改价或官方 catalog 更新不会改写已有历史结果。
- 检查 allowlist 投影不引入 API Key、来源 URL 或其它敏感/无关字段。

### 7. Automated acceptance coverage

- Unit：schema、122-entry catalog manifest、price profiles、matcher/candidate listing、默认配置、成本金额。
- Storage：全部迁移/升级/幂等矩阵及保存不变量。
- Testing Library：combobox 搜索/自由输入/键盘/ARIA，打开已有自定义配置不被覆盖，字段变更和手动改价的来源转换。
- Playwright config：按 Provider 过滤并选择代表性的 alias/snapshot/免费模型、目录外 ID 保留、官方价格、自定义保存刷新、binding 不匹配清空、显式关闭保持、估算声明与响应式可达性。
- 所有模型网络请求继续由 fixture 拦截；价格功能本身不得访问网络。

### 8. Documentation and completion review

- 根据最终实现用 `trellis-update-spec` 判断是否应更新 frontend state/type-safety contract。
- 对照 PRD acceptance criteria 逐项记录证据。
- 运行 GitNexus `detect_changes`，确认仅影响价格契约、配置持久化、配置 UI、相关测试/规范。
- 使用 `trellis-check` 做独立质量验证，再进入 `trellis-finish-work`。

## Validation Commands

先运行 focused tests，再运行完整质量门：

```bash
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
npm run test:e2e
git diff --check
```

提交前：

```bash
node .gitnexus/run.cjs detect-changes --repo Vision-Model-Arena --scope compare --base-ref main
```

若当前 GitNexus CLI 参数不同，先查看 `detect-changes --help` 并执行等价的 compare/main 检查。

## Expected Files and Blast-Radius Checkpoints

| Area | Expected files | Pre-edit GitNexus targets / risk focus |
| --- | --- | --- |
| Domain schema/defaults/catalog | `src/core/model-config.ts`, new `src/core/official-model-catalog.ts` | `createDefaultModelConfigs`; schema consumers, catalog lookup and snapshot flow |
| Persistence | `src/infrastructure/storage/model-config-repository.ts` | `ModelConfigRepository`, `ensureDefaults`, `list`, `get`, `save`; app bootstrap and connection status |
| Form/selector behavior | `src/features/model-config/ModelConfigSheet.tsx`, likely new `src/features/model-config/ModelIdCombobox.tsx` | `ModelConfigSheet`, `toFormValues`, `buildConfig`, `applyProviderPreset`; reset/watch, free-input combobox and connection contract |
| Unit/storage fixtures | `tests/helpers.ts`, `tests/unit/core.test.ts`, `tests/unit/storage.test.ts` | ModelConfig construction and repository expectations |
| UI/E2E | `tests/unit/app.test.tsx`, `tests/e2e/config.spec.ts` | config sheet interactions and viewport suite |
| Specs, if warranted | `.trellis/spec/frontend/state-management.md`, `.trellis/spec/frontend/type-safety.md` | persisted DTO/source contract only |

`src/core/pricing.ts`、Provider adapters、Arena orchestrator 和 IndexedDB database schema 预期不需要修改；候选目录不应被接入请求 allowlist。若实施中发现必须修改这些边界，先停下补充设计与 impact 分析，不直接扩大范围。

## Rollback Points

1. 完成 catalog/schema + manifest unit tests 后形成第一个可验证点。
2. 完成 repository migration + fake-indexeddb tests 后形成第二个可验证点。
3. 完成表单转换 + UI/E2E tests 后再跑完整质量门。
4. 不 bump IndexedDB version；若 UI 回归，可回退表单接线而保留独立 catalog/repository 测试定位问题。

## Known Baseline Note

当前 `tests/e2e/config.spec.ts` 中豆包预期模型 ID 与 `providerPresets.doubao.defaultModelId` 存在既有不一致。价格任务以当前 provider preset 和已确认 PRD 的 `doubao-seed-2-0-pro-260215` 为边界；实施前先记录 baseline，除非用户另行确认，不借本任务升级模型 ID。

## Implementation Result (2026-08-22)

- 新增静态 catalog：8 个官方 Provider、122 个精确 ID；与 research manifest 机械比对为 122 个唯一 ID、缺失 0。
- 新增 `official | custom | null` 价格来源状态，当前 schema 与遗留 persisted DTO 分离；IndexedDB 版本保持 1。
- 空库默认 OpenAI/Anthropic 带官方价；遗留 null 精确匹配自动补齐，遗留非空价转 custom，显式关闭不回填，official 随 catalog 更新。
- 模型 ID 升级为 Provider 过滤的可搜索自由输入 combobox；`openai-chat` 保持普通输入，目录外 ID 可保存且不猜价。
- UI 明确显示 `USD/CNY / 1M Tokens（100 万 Token）`、官方/自定义来源、核验口径与估算声明。
- 保持 `PricingConfig`、`calculateCost()`、Provider adapters、历史快照和 `DATABASE_VERSION` 不变。

### Verification evidence

- `npm run typecheck`：通过。
- `npm run lint`：通过，0 warnings。
- `npm run test:coverage`：9 个文件、65 项测试通过；总语句覆盖率 72.07%。
- `npm run build`：通过；`npm run verify:dist`：通过。
- `npm run test:e2e`：21 项 Chromium 测试通过，覆盖 375/768/1024/1440/1536 响应式视口。
- `git diff --check`：通过；新增文件单独 whitespace check 无告警。
- GitNexus `detect-changes --scope compare --base-ref main`：HIGH，31 个已索引符号、8 条流程；主要是配置 Sheet、repository 和 App 配置加载链路，另含用户已有 `AGENTS.md/CLAUDE.md` 改动。完整质量门均通过。
- `.trellis/spec/` 无需更新：本次新增的是任务特有的价格目录/迁移状态机，没有形成新的全项目编码约定。

### Finish state

实现已经完成并验证，但工作树中的本任务代码尚未提交。`trellis-finish-work` 因此按规则停止在归档前，任务保持 `in_progress`；未运行 commit、archive 或 session journal。
