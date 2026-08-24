# 模型价格仅随所选模型填充

## Goal

让配置表单中的官方默认价格只由用户当前明确选择或输入的精确模型 ID 触发，避免切换服务商时同时带入该平台预设模型及其价格，造成“按平台定价”的误解。

## Background

- 当前官方价格目录已经按 `provider + 官方 Base URL + 精确 modelId` 匹配，每个模型 entry 独立引用价格 profile；目录和成本公式无需调整。
- 当前 `ModelConfigSheet.applyProviderPreset()` 在切换服务商时同时写入 `providerPresets[provider].defaultModelId`。价格 binding effect 随后命中该模型，因此用户尚未选择模型就会看到价格。
- 已有内置 OpenAI/Anthropic 配置是完整、已保存的模型配置，继续保留各自模型及官方价；本任务只改变用户主动切换表单服务商时的草稿转换。

## Requirements

### R1. 服务商切换只建立平台上下文

- 用户切换服务商后，继续应用该平台的默认显示名称、官方 Base URL、视觉能力和现有 Origin/API Key 安全规则。
- 模型 ID 必须清空，不再自动写入平台预设的默认模型。
- Token 价格必须同步清空并关闭，`pricingSource` 变为 `null`，不得短暂或持久保留旧模型/新平台默认模型的数值。

### R2. 模型选择是官方价格的触发源

- 用户从当前平台候选中选择精确模型后，加载该模型 entry 的输入价、输出价、币种和版本，来源为 `official`。
- 用户直接输入或粘贴一个能精确匹配当前官方平台与官方 Base URL 的模型 ID 时，保持现有自动匹配能力。
- 同一平台切换到另一价格不同的模型时，价格必须随模型变化。

### R3. 未匹配模型不得猜价

- 空模型 ID、目录外 ID、自定义兼容端点或无效 URL 均保持价格未配置。
- 用户仍可主动开启价格并填写自定义值；该行为继续标记为 `custom`。

### R4. 保持现有安全与持久化语义

- 跨 Origin 切换服务商继续清除旧 API Key、连接状态和测试时间。
- 打开已有配置时不覆盖已保存的官方价、自定义价或显式关闭状态。
- 不修改官方模型目录、价格数值、币种单位、IndexedDB schema、repository reconciliation 或成本计算公式。

## Acceptance Criteria

- [x] 从任意已有模型切换服务商后，模型 ID 为空，价格显示“未配置”，输入/输出价格不会沿用旧值，也不会自动出现新平台默认模型价格。
- [x] 切换到 Qwen 后选择 `qwen3-vl-plus`，自动得到 CNY 1 输入 / 10 输出（每 1M Tokens）。
- [x] 在同一 Qwen 平台改选 `qwen3-vl-flash`，自动变为 CNY 0.15 输入 / 1.5 输出（每 1M Tokens），证明数值由模型而非平台决定。
- [x] 直接输入其它精确官方模型仍能自动匹配；输入目录外模型则保持未配置。
- [x] 切换到不同 Origin 仍清除旧 API Key，连接测试必须在用户选定模型后才能使用完整草稿。
- [x] 初始内置 OpenAI/Anthropic 配置及已保存配置的价格展示不回归。
- [x] Testing Library、Playwright、类型检查、Lint、覆盖率、构建、静态产物审计和全量 E2E 通过。

## Out of Scope

- 修改任何官方模型价格、价格单位或目录收录范围。
- 删除 `providerPresets.defaultModelId`；它仍用于内置默认配置和其它明确需要默认模型的场景。
- 改变用户自定义价格、历史成本快照或 repository 升级策略。
- 让自定义/代理平台借用原厂模型价格。
