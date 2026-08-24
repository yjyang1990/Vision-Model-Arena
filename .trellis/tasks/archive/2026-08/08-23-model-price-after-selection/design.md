# Technical Design: 模型价格仅随所选模型填充

## 1. Change Boundary

最小行为差距位于 `ModelConfigSheet.applyProviderPreset()`：平台切换事件不应同时替用户完成模型选择。价格目录和 matcher 已按精确模型工作，不需要改动 core 或 storage。

预期修改：

- `src/features/model-config/ModelConfigSheet.tsx`：平台切换时清空模型与价格，并同步 pricing binding baseline，避免 effect 重新应用旧值。
- `tests/unit/app.test.tsx`：覆盖“平台切换先清空，选择两个同平台模型后价格分别匹配”。
- `tests/e2e/config.spec.ts`：把国内平台预设用例改为显式选择模型后再断言价格与连接请求。
- `.trellis/spec/frontend/state-management.md`：记录“父级 preset 变化必须清空依赖用户选择的子级值和派生状态”的回归规则。

明确不修改：官方目录、provider preset 数据、默认配置创建、repository、成本计算、数据库版本和模型请求 adapter。

## 2. State Transition

```text
用户切换 provider
  -> 写入 provider / displayName / official Base URL / supportsVision
  -> 按现有规则清理跨 Origin API Key 与连接结果
  -> modelId = ''
  -> pricingEnabled = false
  -> pricingSource = null
  -> input/output = 0，currency 仅作为空白编辑态显示口径
  -> pricing binding baseline = 新 provider + 新 Base URL + 空 modelId

用户选择或输入 modelId
  -> resolvePricingBinding(provider, Base URL, modelId)
  -> 精确命中：应用该 entry 的价格
  -> 未命中：保持未配置
```

显式更新 baseline 是为了让已有 binding effect 把平台切换视为已经完成的一次原子转换，避免 React Hook Form 多字段更新期间出现旧模型价格闪回。随后 model ID 的任何真实变化仍会产生新 key 并触发现有精确匹配。

## 3. Compatibility

- `createDefaultModelConfigs()` 继续通过 preset 的默认模型创建两条完整内置配置。
- 打开或切换已有配置仍由 `useLayoutEffect` reset 原值，不触发重新匹配。
- `defaultCurrency(provider)` 只决定无价格编辑态的币种初值，不提供任何数值价格。
- 保存 schema 和 repository 仍强制 `official/custom/null` 三态不变量。

## 4. Risks and Controls

| Risk | Control |
| --- | --- |
| 多个 `setValue` 导致 effect 观察到中间状态 | 在平台处理器中按最终空模型 binding 更新 baseline，并同步调用清空价格转换 |
| 测试仍只验证平台预设价，掩盖模型依赖 | 用同一 Qwen 平台两个不同价模型做连续断言 |
| MiniMax 连接测试在空模型下发送请求 | E2E 显式选择 `MiniMax-M3` 后再测试连接 |
| 改动误伤已有配置 reset | 保留现有 layout-effect baseline，增加内置配置价格回归断言 |

## 5. Rollback

回滚仅需恢复 `applyProviderPreset()` 的模型赋值与对应测试；没有数据迁移或持久化格式变化。
