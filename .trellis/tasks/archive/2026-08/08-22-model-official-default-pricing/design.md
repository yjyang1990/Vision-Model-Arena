# Technical Design: 模型官方默认价格与可编辑配置

## 1. Architecture and Boundaries

保持现有浏览器内数据流，不增加后端、价格接口或运行时网页抓取：

```text
随应用发布的静态官方价格表（core）
  -> 服务商 + 规范化 Base URL + 模型 ID 精确匹配（core contract）
  -> 配置表单的官方默认 / 用户自定义 / 未配置状态（feature）
  -> ModelConfigRepository 兼容读取与幂等补齐（infrastructure/storage）
  -> IndexedDB modelConfigs
  -> 运行开始时的非敏感价格快照
  -> 现有 calculateCost -> 当前结果 / 历史结果
```

- `core/` 只拥有可序列化价格契约、静态价格定义和纯匹配逻辑，不依赖 React 或 IndexedDB。
- `ModelConfigSheet` 负责用户触发的表单状态转换，不直接操作 IndexedDB。
- `ModelConfigRepository` 是遗留记录兼容、官方价升级和保存不变量的唯一持久化边界。
- `src/core/pricing.ts` 的平面成本公式保持不变；本任务不扩展缓存、上下文阶梯或峰谷自动计费。

## 2. Domain Contract

### 2.1 Price source

在 `src/core/model-config.ts` 增加显式来源契约：

```ts
type PricingSource = 'official' | 'custom';

interface ModelConfig {
  // existing fields...
  pricing: PricingConfig | null;
  pricingSource: PricingSource | null;
}
```

当前版本的合法组合只有三种：

| `pricing` | `pricingSource` | 含义 |
| --- | --- | --- |
| 非空 | `official` | 由当前静态官方价格表管理，后续发版可更新 |
| 非空 | `custom` | 用户覆盖值，后续发版不得更新 |
| `null` | `null` | 未配置或用户主动关闭估算 |

Zod 在当前表单和保存边界校验上述组合。只有 repository 的遗留记录读取 schema 允许 `pricingSource` 缺失，以区分升级前数据与用户在新版本中主动保存的 `null`。

`PricingConfig` 继续使用现有四个字段，不改变成本计算输入：

```ts
interface PricingConfig {
  inputPerMillion: number;
  outputPerMillion: number;
  currency: string;
  version: string;
}
```

### 2.2 History compatibility

`toNonSecretModelSnapshot` 继续快照实际 `pricing`，其中 `version` 已说明官方核验日期/口径或用户版本。`pricingSource` 不参与成本公式，也不要求迁移旧历史记录。已有运行和历史结果继续使用运行开始时冻结的价格与成本，不追溯重算。

## 3. Static Official Model Catalog

新增纯模块 `src/core/official-model-catalog.ts`。它实现 `research/compatible-model-catalog-2026-08-22.md` 的版本化静态目录：8 个官方 Provider、122 个精确模型 ID；`openai-chat` 没有统一官方价，不进入目录。

为避免 alias/snapshot 重复 122 份价格与来源，目录分成价格 profile 与精确模型 entry 两层：

```ts
interface OfficialPriceProfile {
  id: string;
  pricing: PricingConfig;
  verifiedAt: '2026-08-22';
  scope: string;
  sourceUrls: readonly string[];
  reviewBefore?: string;
}

interface OfficialModelCatalogEntry {
  provider: Exclude<ModelProvider, 'openai-chat'>;
  officialBaseUrl: string;
  modelId: string;
  displayName: string;
  family: string;
  idKind: 'model' | 'alias' | 'snapshot';
  priceProfileId: string;
}
```

- `OfficialPriceProfile.pricing.version` 使用不超过 80 字符的稳定文案，例如 `官方价 2026-08-22 · 北京 · ≤32K · 未缓存`。
- 同一 alias/snapshot 组可引用同一 profile，但每个可调用 ID 都保留独立 entry；不在运行时推导 alias、前缀或日期版本。
- `scope` 记录最低上下文档、地域、标准服务、未缓存、纯文本输出或高峰等可审计口径；来源 URL 只用于维护与详情显示，不进入请求或敏感快照。
- 目录数组只读并在模块初始化/测试中验证：精确 binding key 无重复、profile 引用存在、币种/数值合法、核验日期存在、Provider 数量与总数符合 manifest。
- GPT-5.6 Sol profile 记录 `reviewBefore: '2026-11-21'`；一般条目使用厂商稳定标价而非限时折扣。
- 页面加载、打开配置和运行模型时均不访问来源 URL；目录只随应用发版更新。

### 3.1 Matching and listing contracts

提供两个职责分离的纯查询：

```ts
matchOfficialModelPrice(binding): OfficialPriceMatch | null
listOfficialModelCandidates(provider): readonly OfficialModelCandidate[]
```

`matchOfficialModelPrice` 的契约：

1. provider 必须是对应官方 Provider，`openai-chat` 不借用其它平台价格。
2. Base URL 经现有 `normalizeEndpoint()` 处理后与 entry 的官方 Base URL 完全相等；尾部 `/` 归一化后视为同一地址，额外 path/query 不匹配。
3. 模型 ID trim 后进行大小写敏感的完全匹配；官方 alias 与 snapshot 也是目录中的精确 entry，不做模糊推断。
4. 匹配成功返回克隆后的 `PricingConfig` 及只读显示元数据，避免表单修改静态 profile；任一条件不符返回 `null`。

`listOfficialModelCandidates` 只按 Provider 返回可搜索候选，按 family/displayName/modelId 稳定排序。它不负责价格绑定，也不把目录变成白名单；自定义 `openai-chat` 返回空候选。`core` 不反向依赖 `infrastructure/security`，UI 和 repository 在现有安全边界先规范化 URL，再调用 matcher。

## 4. Configuration State Transitions

### 4.1 Searchable free-input model selector

将现有 Model ID 纯文本输入升级为可编辑 combobox，但底层表单值仍是字符串：

- 当前 Provider 为 8 个官方 Provider 之一时，调用 `listOfficialModelCandidates(provider)`；`openai-chat` 保持普通自由输入体验，不显示官方候选。
- 输入文本按 model ID、displayName 和 family 做大小写不敏感的子串过滤；候选最多为 Qwen 的 53 项，无需虚拟化。
- 选择候选时写入该 entry 的精确 `modelId`，随后由统一 binding 转换逻辑加载官方价；候选行可辅助展示 family、alias/snapshot 类型和输入/输出价。
- 用户直接输入、粘贴或保留目录外值时不自动改写，不要求从列表中选择；blur/Tab 提交当前自由文本。
- 使用语义化 `role="combobox"`、`aria-expanded`、`aria-controls`、`aria-activedescendant` 与 `role="listbox"/"option"`。ArrowUp/ArrowDown 移动高亮，Enter 选择高亮项，Escape 关闭，Tab 保留当前输入并正常移焦。
- 切换 Provider 后候选源立即变化；已有 Model ID 的清理/保留仍服从下面的 pricing binding 规则，不由候选组件自行猜测。

### 4.2 Pricing binding transitions

表单维护一个由 provider、规范化 Base URL 和 trim 后模型 ID 组成的 pricing binding key。状态转换如下：

| 事件 | 匹配结果 | 新价格状态 |
| --- | --- | --- |
| 打开已有配置或切换编辑对象 | 不重新匹配 | 原值原样显示，避免覆盖自定义价 |
| 任一 binding 字段实际变化 | 精确匹配目录 entry | 写入该 entry 的官方价格，来源 `official` |
| 任一 binding 字段实际变化 | 不匹配或 URL 无效 | 清空价格，来源 `null` |
| 手动修改输入价、输出价、币种或版本 | 已启用价格 | 保留输入值，来源改为 `custom` |
| 关闭价格估算 | 任意 | `pricing: null`、来源 `null` |
| 重新启用价格估算 | 精确匹配目录 entry | 恢复当前官方价，来源 `official` |
| 重新启用价格估算 | 不匹配 | 使用可编辑空白/零值，保存后来源 `custom` |

规范化 binding key 未变化时（例如只增删官方 URL 末尾 `/`）不清除自定义价格。

实现上复用现有 `useLayoutEffect`：切换编辑对象时先写入 binding baseline，再 reset 表单。后续监听只响应用户造成的 key 变化，防止打开表单时把已保存的自定义价格覆盖。`applyProviderPreset()` 同步应用价格转换；价格输入的显式 change handler 将来源标记为 `custom`。

UI 保持现有右侧 sheet 与 Tailwind 体系，只增加必要反馈：

- Model ID combobox 候选明确标出模型 ID；自由输入值不显示为伪候选或“官方模型”；
- 价格摘要显示“官方默认”“自定义”或“未配置”；
- 已启用时显示价格版本/适用口径；
- 明确提示“费用仅供估算，以供应商最终账单为准”，并说明缓存、长上下文和峰谷差异不在当前估算内；
- 保持可见 label、44px 目标、键盘操作和现有响应式布局。

## 5. Persistence and Upgrade Reconciliation

### 5.1 Compatible read

`ModelConfigRepository` 读取 IndexedDB 原始对象时使用允许 `pricingSource` 缺失的 persisted schema，再归一化为当前 `ModelConfig`。不修改 store、index 或 keyPath，`DATABASE_VERSION` 保持 1。

### 5.2 `ensureDefaults()` algorithm

`ensureDefaults()` 不再在“已有任意记录”时直接返回，而是在每次配置 reload 时执行以下幂等 reconciliation：

1. 表为空：创建现有 OpenAI、Anthropic 两条默认配置，并直接带当前官方价及 `official` 来源。
2. 遗留记录缺少 `pricingSource`：
   - `pricing` 非空：保留所有价格字段，补标为 `custom`；
   - `pricing` 为空且 binding 精确匹配任一目录 entry：补入当前官方价，标记为 `official`；
   - `pricing` 为空且不匹配：保持空值，补入显式 `null` 来源。
3. 当前记录来源为 `official`：
   - 仍精确匹配：与 catalog 对齐，支持未来发版更新官方价格；
   - 已不匹配：清空价格并将来源设为 `null`。
4. 当前记录来源为 `custom` 或显式 `null`：保持原值，不因 reload 或官方价格版本变化覆盖。
5. 在一个 readwrite transaction 中只写入结构或有效价格确有变化的记录，保留 `createdAt`；无变化时不写，保证重复执行稳定。

保存边界再次执行不变量检查：`official` 来源必须由规范化 binding 重新解析当前 catalog；`custom` 必须有非空价格；`null` 来源必须配合 `pricing: null`。这样组件或测试调用方不能持久化“官方来源 + 任意价格”的矛盾状态。

## 6. Cost and Display Behavior

- `calculateCost()` 继续按输入/输出总 Token 和平面每百万 Token 价格计算。
- 官方默认价、自定义价走同一计算路径；差异仅在来源、版本和升级策略。
- 缺少 usage 或价格时继续返回 `null`。
- 官方价格的 `version` 明确写出日期和口径；自定义价格缺少用户版本时继续回退为“用户配置”。
- 历史结果保留当次运行的 `pricingVersion` 与成本金额，配置页后续改价不影响历史。

## 7. Validation Strategy

### Core unit tests

- manifest 不变量：8 个 Provider、122 个无重复精确 ID；逐 Provider 数量为 33/13/53/1/7/10/4/1；全部 profile 引用、币种、数值、核验日期、来源与适用口径有效。
- 对 manifest 每个 entry 做表驱动断言，证明精确价格与 `research/compatible-model-catalog-2026-08-22.md` 一致；特别覆盖 0 元模型、alias/snapshot 复用、Qwen 最低档、DeepSeek 高峰和 GPT-5.6 Sol 复核日期。
- 精确 provider/Base URL/model 匹配、尾 `/` 规范化、大小写/前缀/未列出 alias/自定义端点不匹配；匹配结果为副本。
- Provider 候选列表稳定排序且只含该 Provider，`openai-chat` 无官方候选。
- 默认 OpenAI/Anthropic 配置带官方价；`calculateCost` 对官方平面价仍给出预期金额。
- 当前 schema 拒绝价格与来源矛盾组合。

### IndexedDB repository tests

- 空库创建带官方价的默认配置。
- 遗留精确匹配 + `pricing: null` 自动补齐。
- 遗留非空价格原值保留并标为 `custom`。
- 显式关闭后的 `null` 不会在 reload 时再次补齐。
- 旧 `official` 版本升级为 catalog 当前值，自定义值保持不变。
- 不匹配的官方来源记录被清空；重复 `ensureDefaults()` 结果不再变化。

### UI and E2E tests

- 初始官方配置展示价格、来源、版本和估算声明。
- Model ID combobox 可按 ID/displayName/family 搜索，鼠标与 Arrow/Enter/Escape/Tab 路径均可用，ARIA 关系正确。
- 选择代表性的 alias、snapshot、免费模型和各 Provider 模型时写入精确 ID 并填入对应默认价；切换 Provider 后候选正确过滤。
- 直接输入目录外 ID、粘贴自定义 ID 或在 `openai-chat` 中输入时可保存，不被候选强制改写，价格保持未配置。
- 改价后来源变为自定义，保存、刷新仍保留。
- 改 provider/Base URL/model ID 后按精确匹配加载或清空；规范化后相同的 URL 不误清自定义价。
- 主动关闭价格后刷新仍关闭；重新选择目录内官方模型可恢复官方默认。
- 不发出任何真实厂商请求来获取价格。

### Full quality gate

执行 typecheck、lint、coverage、build、静态产物审计、Playwright 和 `git diff --check`。提交前运行 GitNexus `detect_changes` 对比 `main`。

## 8. Risks and Rollback

| Risk | Mitigation |
| --- | --- |
| 表单 reset/watch 误把自定义价覆盖为官方价 | `useLayoutEffect` 建立 binding baseline，并用 UI 回归覆盖打开、切换、编辑三类路径 |
| 无法区分遗留 `null` 与用户主动关闭 | persisted schema 区分字段缺失与显式 `null`，迁移后写回来源状态 |
| 官方复杂计费被平面价低估或高估 | UI/version 明示口径；DeepSeek 采用高峰价；不宣称等同账单 |
| 122 项目录人工录入出现重复、漏项或错绑 profile | manifest 作为单一核验清单，增加总数/分 Provider/逐 entry 表驱动不变量测试 |
| 官方价格过期 | 来源 URL、核验日期与 `reviewBefore` 随 catalog 保存，价格更新必须经发版和测试；GPT-5.6 Sol 单列到期复核 |
| 迁移重复写 IndexedDB | 结构比较后只写变化项，增加重复 reconciliation 测试 |

回滚不需要数据库降级：新增字段是 IndexedDB 记录的附加属性，store 结构不变；旧版本会忽略未知字段。回滚后已持久化价格仍是普通 `PricingConfig`，成本计算可继续使用。
