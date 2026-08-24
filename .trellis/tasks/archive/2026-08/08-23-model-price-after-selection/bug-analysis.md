## Bug Analysis: 平台切换隐式选择模型并带出价格

### 1. Root Cause Category

- **Category**: E - Implicit Assumption
- **Specific Cause**: `ProviderPreset.defaultModelId` 同时服务于完整内置配置和表单平台切换。表单沿用了“选择平台即同意选择其默认模型”的隐式假设，随后正确的精确模型 matcher 又为这个未经用户选择的模型填入价格，因此界面呈现为按平台定价。

### 2. Why Fixes Failed

1. 初始实现只验证 matcher 是否按 `provider + Base URL + modelId` 精确返回价格，没有验证 `modelId` 是用户明确选择还是由父级 preset 隐式写入。
2. 原 E2E 用例逐平台断言预设模型及价格，反而把错误的耦合当成期望；缺少“平台切换后的空状态”和“同一平台两个不同价模型”这两个判别性证据。

### 3. Prevention Mechanisms

| Priority | Mechanism | Specific Action | Status |
| --- | --- | --- | --- |
| P0 | Architecture | 父级 preset 变化时原子清空依赖的用户选择、派生价格和 binding baseline | DONE |
| P0 | Test Coverage | Testing Library 与 Playwright 均验证平台切换为空，再验证同一 Qwen 平台两个模型得到不同价格 | DONE |
| P1 | Documentation | 在 frontend state-management spec 记录 dependent-selection reset 规则 | DONE |
| P1 | Code Review | 审查 preset 变更时区分“完整 seed 默认值”和“用户表单选择值” | DONE |

### 4. Systematic Expansion

- **Similar Issues**: provider、Base URL、model ID、API Key、连接状态和价格都是同一草稿内有关联但所有权不同的字段；任何父级字段变化都需要审计哪些子级值必须失效。
- **Design Improvement**: preset 只建立平台上下文；模型价格继续由精确 binding 统一解析，不在 provider handler 中维护平台价格表。
- **Process Improvement**: 对派生状态回归使用判别性样例——同一父级下至少两个不同结果——避免仅用跨平台样例让父级映射和子级映射都能通过。

### 5. Knowledge Capture

- [x] 更新 `.trellis/spec/frontend/state-management.md`。
- [x] 增加 Testing Library 与 Playwright 回归。
- [x] 确认本应用仓库不存在 `src/templates/markdown/spec/`，没有可同步的 Trellis 模板源；不创建伪模板目录。
- [x] 本次任务文件记录根因、修复与验证证据。
