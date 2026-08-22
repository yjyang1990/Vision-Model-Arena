import type { PricingConfig, ProviderKind } from '@/core/model-config';

export const OFFICIAL_PRICE_VERIFIED_AT = '2026-08-22' as const;
export const OFFICIAL_PRICING_UNIT = 'per_million_tokens' as const;
export const OFFICIAL_PRICING_UNIT_LABEL = '/ 1M Tokens' as const;

export type OfficialProviderKind = Exclude<ProviderKind, 'openai-chat'>;
export type OfficialModelIdKind = 'model' | 'alias' | 'snapshot';

export interface OfficialPriceProfile {
  id: string;
  pricing: PricingConfig;
  unit: typeof OFFICIAL_PRICING_UNIT;
  verifiedAt: typeof OFFICIAL_PRICE_VERIFIED_AT;
  scope: string;
  sourceUrls: readonly string[];
  reviewBefore?: string;
}

export interface OfficialModelCatalogEntry {
  provider: OfficialProviderKind;
  officialBaseUrl: string;
  modelId: string;
  displayName: string;
  family: string;
  idKind: OfficialModelIdKind;
  priceProfileId: string;
}

export interface OfficialModelBinding {
  provider: ProviderKind;
  baseUrl: string;
  modelId: string;
}

export interface OfficialModelCandidate extends OfficialModelCatalogEntry {
  pricing: PricingConfig;
  unit: typeof OFFICIAL_PRICING_UNIT;
}

export interface OfficialPriceMatch extends OfficialModelCandidate {
  verifiedAt: typeof OFFICIAL_PRICE_VERIFIED_AT;
  scope: string;
  sourceUrls: readonly string[];
  reviewBefore?: string;
}

const officialBaseUrls: Record<OfficialProviderKind, string> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  minimax: 'https://api.minimaxi.com/v1',
  zhipu: 'https://open.bigmodel.cn/api/paas/v4',
  doubao: 'https://ark.cn-beijing.volces.com/api/v3',
  kimi: 'https://api.moonshot.cn/v1',
  deepseek: 'https://api.deepseek.com',
};

const sourceUrls: Record<OfficialProviderKind, readonly string[]> = {
  openai: [
    'https://developers.openai.com/api/docs/models/all',
    'https://developers.openai.com/api/docs/pricing',
    'https://developers.openai.com/api/docs/deprecations',
  ],
  anthropic: [
    'https://platform.claude.com/docs/en/about-claude/models/overview',
    'https://platform.claude.com/docs/en/about-claude/pricing',
    'https://platform.claude.com/docs/en/about-claude/model-deprecations',
  ],
  qwen: [
    'https://help.aliyun.com/en/model-studio/vision-model/',
    'https://help.aliyun.com/en/model-studio/model-pricing',
    'https://help.aliyun.com/en/model-studio/qwen-api-via-openai-chat-completions',
  ],
  minimax: [
    'https://platform.minimaxi.com/docs/guides/pricing-paygo',
    'https://platform.minimaxi.com/docs/api-reference/text-openai-api',
  ],
  zhipu: [
    'https://docs.bigmodel.cn/cn/guide/start/model-overview',
    'https://bigmodel.cn/pricing',
  ],
  doubao: [
    'https://docs.volcengine.com/docs/82379/1330310?lang=zh',
    'https://docs.volcengine.com/docs/82379/1544106?lang=zh',
  ],
  kimi: [
    'https://platform.kimi.com/docs/models',
    'https://platform.kimi.com/docs/pricing/chat-k3',
    'https://platform.kimi.com/docs/pricing/chat-k27-code',
    'https://platform.kimi.com/docs/pricing/chat-k26',
  ],
  deepseek: ['https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'],
};

function createProfile(
  id: string,
  inputPerMillion: number,
  outputPerMillion: number,
  currency: 'USD' | 'CNY',
  versionScope: string,
  scope: string,
  provider: OfficialProviderKind,
  reviewBefore?: string,
): OfficialPriceProfile {
  return {
    id,
    pricing: {
      inputPerMillion,
      outputPerMillion,
      currency,
      version: `官方价 ${OFFICIAL_PRICE_VERIFIED_AT} · ${versionScope}`,
    },
    unit: OFFICIAL_PRICING_UNIT,
    verifiedAt: OFFICIAL_PRICE_VERIFIED_AT,
    scope,
    sourceUrls: sourceUrls[provider],
    ...(reviewBefore === undefined ? {} : { reviewBefore }),
  };
}

export const officialPriceProfiles: readonly OfficialPriceProfile[] = Object.freeze([
  createProfile('openai-chat-latest', 5, 30, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-4.1', 2, 8, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-4.1-mini', 0.4, 1.6, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-4o', 2.5, 10, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-4o-mini', 0.15, 0.6, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.1', 1.25, 10, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.2', 1.75, 14, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.2-pro', 21, 168, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.3-codex', 1.75, 14, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.4', 2.5, 15, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.4-mini', 0.75, 4.5, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.4-nano', 0.2, 1.25, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.4-pro', 30, 180, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.5', 5, 30, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.5-pro', 30, 180, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.6-sol', 4, 20, 'USD', '促销 · ≤272K · 未缓存', '官方促销标准价、输入不超过 272K、缓存未命中', 'openai', '2026-11-21'),
  createProfile('openai-gpt-5.6-terra', 2, 12, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),
  createProfile('openai-gpt-5.6-luna', 0.2, 1.2, 'USD', '标准在线 · 未缓存', '标准在线、缓存未命中', 'openai'),

  createProfile('anthropic-fable-5', 10, 50, 'USD', 'Global · 未缓存', 'Global 标准在线、缓存未命中', 'anthropic'),
  createProfile('anthropic-opus-5', 5, 25, 'USD', 'Global · 未缓存', 'Global 标准在线、缓存未命中', 'anthropic'),
  createProfile('anthropic-sonnet-5', 2, 10, 'USD', 'Global · 未缓存', 'Global 标准在线、缓存未命中', 'anthropic'),
  createProfile('anthropic-haiku-4.5', 1, 5, 'USD', 'Global · 未缓存', 'Global 标准在线、缓存未命中', 'anthropic'),
  createProfile('anthropic-opus-4', 5, 25, 'USD', 'Global · 未缓存', 'Global 标准在线、缓存未命中', 'anthropic'),
  createProfile('anthropic-sonnet-4', 3, 15, 'USD', 'Global · 未缓存', 'Global 标准在线、缓存未命中', 'anthropic'),

  createProfile('qwen-3.8-max', 12, 36, 'CNY', '北京 · ≤1M · 未缓存', '中国北京、上下文不超过 1M、缓存未命中', 'qwen'),
  createProfile('qwen-3.8-27b', 3, 12, 'CNY', '北京 · ≤1M · 未缓存', '中国北京、上下文不超过 1M、缓存未命中', 'qwen'),
  createProfile('qwen-3.7-max', 12, 36, 'CNY', '北京 · ≤1M · 未缓存', '中国北京、上下文不超过 1M、缓存未命中', 'qwen'),
  createProfile('qwen-3.7-plus', 2, 8, 'CNY', '北京 · ≤256K · 未缓存', '中国北京、稳定标价、上下文不超过 256K、缓存未命中', 'qwen'),
  createProfile('qwen-3.7-flash', 0.2, 0.8, 'CNY', '北京 · ≤32K · 未缓存', '中国北京、上下文不超过 32K、缓存未命中', 'qwen'),
  createProfile('qwen-3.6-plus', 2, 12, 'CNY', '北京 · ≤256K · 未缓存', '中国北京、上下文不超过 256K、缓存未命中', 'qwen'),
  createProfile('qwen-3.6-flash', 1.2, 7.2, 'CNY', '北京 · ≤256K · 未缓存', '中国北京、上下文不超过 256K、缓存未命中', 'qwen'),
  createProfile('qwen-3.6-35b', 1.8, 10.8, 'CNY', '北京 · 标准在线', '中国北京、非分层标准在线、缓存未命中', 'qwen'),
  createProfile('qwen-3.6-27b', 3, 18, 'CNY', '北京 · 标准在线', '中国北京、非分层标准在线、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-plus', 0.8, 4.8, 'CNY', '北京 · ≤128K · 未缓存', '中国北京、上下文不超过 128K、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-flash', 0.2, 2, 'CNY', '北京 · ≤128K · 未缓存', '中国北京、上下文不超过 128K、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-397b', 1.2, 7.2, 'CNY', '北京 · ≤128K · 未缓存', '中国北京、上下文不超过 128K、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-122b', 0.8, 6.4, 'CNY', '北京 · ≤128K · 未缓存', '中国北京、上下文不超过 128K、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-27b', 0.6, 4.8, 'CNY', '北京 · ≤128K · 未缓存', '中国北京、上下文不超过 128K、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-35b', 0.4, 3.2, 'CNY', '北京 · ≤128K · 未缓存', '中国北京、上下文不超过 128K、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-omni-plus', 7, 40, 'CNY', '北京 · 统一输入 · 未缓存', '中国北京、文本/图片/视频统一输入价、文本输出、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-omni-flash', 2.2, 13.3, 'CNY', '北京 · 统一输入 · 未缓存', '中国北京、文本/图片/视频统一输入价、文本输出、缓存未命中', 'qwen'),
  createProfile('qwen-3.5-ocr', 0.5, 2, 'CNY', '北京 · OCR · 未缓存', '中国北京、OCR Chat Completions、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-plus', 1, 10, 'CNY', '北京 · ≤32K · 未缓存', '中国北京、上下文不超过 32K、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-flash', 0.15, 1.5, 'CNY', '北京 · ≤32K · 未缓存', '中国北京、上下文不超过 32K、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-235b-thinking', 2, 20, 'CNY', '北京 · Thinking', '中国北京、仅思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-235b-instruct', 2, 8, 'CNY', '北京 · Instruct', '中国北京、非思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-32b-thinking', 2, 20, 'CNY', '北京 · Thinking', '中国北京、仅思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-32b-instruct', 2, 8, 'CNY', '北京 · Instruct', '中国北京、非思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-30b-thinking', 0.75, 7.5, 'CNY', '北京 · Thinking', '中国北京、仅思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-30b-instruct', 0.75, 3, 'CNY', '北京 · Instruct', '中国北京、非思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-8b-thinking', 0.5, 5, 'CNY', '北京 · Thinking', '中国北京、仅思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-3-vl-8b-instruct', 0.5, 2, 'CNY', '北京 · Instruct', '中国北京、非思考模式、缓存未命中', 'qwen'),
  createProfile('qwen-qvq-max', 8, 32, 'CNY', '北京 · 流式 · 未缓存', '中国北京、仅流式输出、缓存未命中', 'qwen'),
  createProfile('qwen-qvq-plus', 2, 5, 'CNY', '北京 · 流式 · 未缓存', '中国北京、仅流式输出、缓存未命中', 'qwen'),
  createProfile('qwen-vl-max', 1.6, 4, 'CNY', '北京 · 标准在线', '中国北京、标准在线、缓存未命中', 'qwen'),
  createProfile('qwen-vl-plus', 0.8, 2, 'CNY', '北京 · 标准在线', '中国北京、标准在线、缓存未命中', 'qwen'),
  createProfile('qwen-vl-ocr-current', 0.3, 0.5, 'CNY', '北京 · OCR · 未缓存', '中国北京、当前 OCR 版本、缓存未命中', 'qwen'),
  createProfile('qwen-vl-ocr-legacy', 5, 5, 'CNY', '北京 · OCR 旧版', '中国北京、官方仍列出的旧 OCR snapshot、缓存未命中', 'qwen'),
  createProfile('qwen-gui-plus', 1.5, 4.5, 'CNY', '北京 · GUI · 未缓存', '中国北京、图片输入、文本动作输出、缓存未命中', 'qwen'),

  createProfile('minimax-m3', 2.1, 8.4, 'CNY', '标准服务 · ≤512K', '标准服务、上下文不超过 512K、缓存未命中', 'minimax'),

  createProfile('zhipu-5v-turbo', 5, 22, 'CNY', '≤32K · 未缓存', '上下文不超过 32K、缓存未命中', 'zhipu'),
  createProfile('zhipu-4.6v', 1, 3, 'CNY', '≤32K · 未缓存', '上下文不超过 32K、缓存未命中', 'zhipu'),
  createProfile('zhipu-4.6v-flashx', 0.15, 1.5, 'CNY', '≤32K · 未缓存', '上下文不超过 32K、缓存未命中', 'zhipu'),
  createProfile('zhipu-free', 0, 0, 'CNY', '官方免费', '官方免费标准在线价', 'zhipu'),
  createProfile('zhipu-4.1v-thinking-flashx', 2, 2, 'CNY', '统一 Token 价', '官方公布单一 Token 价，输入与输出均按该价', 'zhipu'),

  createProfile('doubao-evolving', 6, 30, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-2.1-pro', 6, 30, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-2.1-turbo', 3, 15, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-2.0-pro', 3.2, 16, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-2.0-lite', 0.6, 3.6, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-2.0-mini', 0.2, 2, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-2.0-code-preview', 3.2, 16, 'CNY', '北京 · ≤32K', '北京地域、上下文不超过 32K、标准在线', 'doubao'),
  createProfile('doubao-character', 0.8, 2, 'CNY', '北京 · 标准在线', '北京地域、非音频输入、标准在线', 'doubao'),

  createProfile('kimi-k3', 20, 100, 'CNY', '1M 上下文 · 未缓存', '1M 上下文统一标准价、缓存未命中', 'kimi'),
  createProfile('kimi-k2.7-code', 6.5, 27, 'CNY', '标准版 · 未缓存', '标准在线、缓存未命中', 'kimi'),
  createProfile('kimi-k2.7-code-highspeed', 13, 54, 'CNY', '高速版 · 未缓存', '高速服务、缓存未命中', 'kimi'),
  createProfile('kimi-k2.6', 6.5, 27, 'CNY', '标准在线 · 未缓存', '标准在线、缓存未命中', 'kimi'),

  createProfile('deepseek-v4-vision', 3, 9, 'CNY', '北京高峰 · 未缓存', '北京时间高峰时段、缓存未命中', 'deepseek'),
]);

type EntryId = string | readonly [modelId: string, idKind: OfficialModelIdKind];

function createEntries(
  provider: OfficialProviderKind,
  family: string,
  displayName: string,
  priceProfileId: string,
  ids: readonly EntryId[],
): OfficialModelCatalogEntry[] {
  return ids.map((id) => ({
    provider,
    officialBaseUrl: officialBaseUrls[provider],
    modelId: typeof id === 'string' ? id : id[0],
    displayName,
    family,
    idKind: typeof id === 'string' ? 'model' : id[1],
    priceProfileId,
  }));
}

export const officialModelCatalog: readonly OfficialModelCatalogEntry[] = Object.freeze([
  ...createEntries('openai', 'Chat', 'Chat Latest', 'openai-chat-latest', [['chat-latest', 'alias']]),
  ...createEntries('openai', 'GPT-4.1', 'GPT-4.1', 'openai-gpt-4.1', [['gpt-4.1', 'alias'], ['gpt-4.1-2025-04-14', 'snapshot']]),
  ...createEntries('openai', 'GPT-4.1', 'GPT-4.1 mini', 'openai-gpt-4.1-mini', [['gpt-4.1-mini', 'alias'], ['gpt-4.1-mini-2025-04-14', 'snapshot']]),
  ...createEntries('openai', 'GPT-4o', 'GPT-4o', 'openai-gpt-4o', [['gpt-4o', 'alias'], ['gpt-4o-2024-08-06', 'snapshot'], ['gpt-4o-2024-11-20', 'snapshot']]),
  ...createEntries('openai', 'GPT-4o', 'GPT-4o mini', 'openai-gpt-4o-mini', [['gpt-4o-mini', 'alias'], ['gpt-4o-mini-2024-07-18', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.1', 'GPT-5.1', 'openai-gpt-5.1', [['gpt-5.1', 'alias'], ['gpt-5.1-2025-11-13', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.2', 'GPT-5.2', 'openai-gpt-5.2', [['gpt-5.2', 'alias'], ['gpt-5.2-2025-12-11', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.2', 'GPT-5.2 pro', 'openai-gpt-5.2-pro', [['gpt-5.2-pro', 'alias'], ['gpt-5.2-pro-2025-12-11', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.3', 'GPT-5.3 Codex', 'openai-gpt-5.3-codex', ['gpt-5.3-codex']),
  ...createEntries('openai', 'GPT-5.4', 'GPT-5.4', 'openai-gpt-5.4', [['gpt-5.4', 'alias'], ['gpt-5.4-2026-03-05', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.4', 'GPT-5.4 mini', 'openai-gpt-5.4-mini', [['gpt-5.4-mini', 'alias'], ['gpt-5.4-mini-2026-03-17', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.4', 'GPT-5.4 nano', 'openai-gpt-5.4-nano', [['gpt-5.4-nano', 'alias'], ['gpt-5.4-nano-2026-03-17', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.4', 'GPT-5.4 pro', 'openai-gpt-5.4-pro', [['gpt-5.4-pro', 'alias'], ['gpt-5.4-pro-2026-03-05', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.5', 'GPT-5.5', 'openai-gpt-5.5', [['gpt-5.5', 'alias'], ['gpt-5.5-2026-04-23', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.5', 'GPT-5.5 pro', 'openai-gpt-5.5-pro', [['gpt-5.5-pro', 'alias'], ['gpt-5.5-pro-2026-04-23', 'snapshot']]),
  ...createEntries('openai', 'GPT-5.6', 'GPT-5.6 Sol', 'openai-gpt-5.6-sol', ['gpt-5.6-sol', ['gpt-5.6', 'alias']]),
  ...createEntries('openai', 'GPT-5.6', 'GPT-5.6 Terra', 'openai-gpt-5.6-terra', ['gpt-5.6-terra']),
  ...createEntries('openai', 'GPT-5.6', 'GPT-5.6 Luna', 'openai-gpt-5.6-luna', ['gpt-5.6-luna']),

  ...createEntries('anthropic', 'Claude 5', 'Claude Fable 5', 'anthropic-fable-5', ['claude-fable-5']),
  ...createEntries('anthropic', 'Claude 5', 'Claude Opus 5', 'anthropic-opus-5', ['claude-opus-5']),
  ...createEntries('anthropic', 'Claude 5', 'Claude Sonnet 5', 'anthropic-sonnet-5', ['claude-sonnet-5']),
  ...createEntries('anthropic', 'Claude 4.5', 'Claude Haiku 4.5', 'anthropic-haiku-4.5', [['claude-haiku-4-5', 'alias'], ['claude-haiku-4-5-20251001', 'snapshot']]),
  ...createEntries('anthropic', 'Claude Opus 4', 'Claude Opus 4.8', 'anthropic-opus-4', ['claude-opus-4-8']),
  ...createEntries('anthropic', 'Claude Opus 4', 'Claude Opus 4.7', 'anthropic-opus-4', ['claude-opus-4-7']),
  ...createEntries('anthropic', 'Claude Opus 4', 'Claude Opus 4.6', 'anthropic-opus-4', ['claude-opus-4-6']),
  ...createEntries('anthropic', 'Claude Sonnet 4', 'Claude Sonnet 4.6', 'anthropic-sonnet-4', ['claude-sonnet-4-6']),
  ...createEntries('anthropic', 'Claude Sonnet 4', 'Claude Sonnet 4.5', 'anthropic-sonnet-4', [['claude-sonnet-4-5', 'alias'], ['claude-sonnet-4-5-20250929', 'snapshot']]),
  ...createEntries('anthropic', 'Claude Opus 4', 'Claude Opus 4.5', 'anthropic-opus-4', [['claude-opus-4-5', 'alias'], ['claude-opus-4-5-20251101', 'snapshot']]),

  ...createEntries('qwen', 'Qwen 3.8', 'Qwen 3.8 Max', 'qwen-3.8-max', ['qwen3.8-max']),
  ...createEntries('qwen', 'Qwen 3.8', 'Qwen 3.8 27B', 'qwen-3.8-27b', ['qwen3.8-27b']),
  ...createEntries('qwen', 'Qwen 3.7', 'Qwen 3.7 Max Vision', 'qwen-3.7-max', [['qwen3.7-max-2026-06-08', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.7', 'Qwen 3.7 Plus', 'qwen-3.7-plus', [['qwen3.7-plus', 'alias'], ['qwen3.7-plus-2026-05-26', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.7', 'Qwen 3.7 Flash', 'qwen-3.7-flash', [['qwen3.7-flash', 'alias'], ['qwen3.7-flash-2026-07-15', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.6', 'Qwen 3.6 Plus', 'qwen-3.6-plus', [['qwen3.6-plus', 'alias'], ['qwen3.6-plus-2026-04-02', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.6', 'Qwen 3.6 Flash', 'qwen-3.6-flash', [['qwen3.6-flash', 'alias'], ['qwen3.6-flash-2026-04-16', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.6', 'Qwen 3.6 35B A3B', 'qwen-3.6-35b', ['qwen3.6-35b-a3b']),
  ...createEntries('qwen', 'Qwen 3.6', 'Qwen 3.6 27B', 'qwen-3.6-27b', ['qwen3.6-27b']),
  ...createEntries('qwen', 'Qwen 3.5', 'Qwen 3.5 Plus', 'qwen-3.5-plus', [['qwen3.5-plus', 'alias'], ['qwen3.5-plus-2026-02-15', 'snapshot'], ['qwen3.5-plus-2026-04-20', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.5', 'Qwen 3.5 Flash', 'qwen-3.5-flash', [['qwen3.5-flash', 'alias'], ['qwen3.5-flash-2026-02-23', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.5', 'Qwen 3.5 397B A17B', 'qwen-3.5-397b', ['qwen3.5-397b-a17b']),
  ...createEntries('qwen', 'Qwen 3.5', 'Qwen 3.5 122B A10B', 'qwen-3.5-122b', ['qwen3.5-122b-a10b']),
  ...createEntries('qwen', 'Qwen 3.5', 'Qwen 3.5 27B', 'qwen-3.5-27b', ['qwen3.5-27b']),
  ...createEntries('qwen', 'Qwen 3.5', 'Qwen 3.5 35B A3B', 'qwen-3.5-35b', ['qwen3.5-35b-a3b']),
  ...createEntries('qwen', 'Qwen 3.5 Omni', 'Qwen 3.5 Omni Plus', 'qwen-3.5-omni-plus', [['qwen3.5-omni-plus', 'alias'], ['qwen3.5-omni-plus-2026-03-15', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.5 Omni', 'Qwen 3.5 Omni Flash', 'qwen-3.5-omni-flash', [['qwen3.5-omni-flash', 'alias'], ['qwen3.5-omni-flash-2026-03-15', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3.5 OCR', 'Qwen 3.5 OCR', 'qwen-3.5-ocr', ['qwen3.5-ocr']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL Plus', 'qwen-3-vl-plus', [['qwen3-vl-plus', 'alias'], ['qwen3-vl-plus-2025-12-19', 'snapshot'], ['qwen3-vl-plus-2025-09-23', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL Flash', 'qwen-3-vl-flash', [['qwen3-vl-flash', 'alias'], ['qwen3-vl-flash-2026-01-22', 'snapshot'], ['qwen3-vl-flash-2025-10-15', 'snapshot']]),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 235B Thinking', 'qwen-3-vl-235b-thinking', ['qwen3-vl-235b-a22b-thinking']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 235B Instruct', 'qwen-3-vl-235b-instruct', ['qwen3-vl-235b-a22b-instruct']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 32B Thinking', 'qwen-3-vl-32b-thinking', ['qwen3-vl-32b-thinking']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 32B Instruct', 'qwen-3-vl-32b-instruct', ['qwen3-vl-32b-instruct']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 30B Thinking', 'qwen-3-vl-30b-thinking', ['qwen3-vl-30b-a3b-thinking']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 30B Instruct', 'qwen-3-vl-30b-instruct', ['qwen3-vl-30b-a3b-instruct']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 8B Thinking', 'qwen-3-vl-8b-thinking', ['qwen3-vl-8b-thinking']),
  ...createEntries('qwen', 'Qwen 3 VL', 'Qwen 3 VL 8B Instruct', 'qwen-3-vl-8b-instruct', ['qwen3-vl-8b-instruct']),
  ...createEntries('qwen', 'QVQ', 'QVQ Max', 'qwen-qvq-max', ['qvq-max']),
  ...createEntries('qwen', 'QVQ', 'QVQ Plus', 'qwen-qvq-plus', ['qvq-plus']),
  ...createEntries('qwen', 'Qwen VL', 'Qwen VL Max', 'qwen-vl-max', ['qwen-vl-max']),
  ...createEntries('qwen', 'Qwen VL', 'Qwen VL Plus', 'qwen-vl-plus', ['qwen-vl-plus']),
  ...createEntries('qwen', 'Qwen VL OCR', 'Qwen VL OCR', 'qwen-vl-ocr-current', [['qwen-vl-ocr', 'alias'], ['qwen-vl-ocr-latest', 'alias'], ['qwen-vl-ocr-2025-11-20', 'snapshot']]),
  ...createEntries('qwen', 'Qwen VL OCR', 'Qwen VL OCR Legacy', 'qwen-vl-ocr-legacy', [['qwen-vl-ocr-2025-08-28', 'snapshot'], ['qwen-vl-ocr-2025-04-13', 'snapshot'], ['qwen-vl-ocr-2024-10-28', 'snapshot']]),
  ...createEntries('qwen', 'GUI Plus', 'GUI Plus', 'qwen-gui-plus', [['gui-plus', 'alias'], ['gui-plus-2026-02-26', 'snapshot']]),

  ...createEntries('minimax', 'MiniMax M3', 'MiniMax M3', 'minimax-m3', ['MiniMax-M3']),

  ...createEntries('zhipu', 'GLM Vision', 'GLM-5V Turbo', 'zhipu-5v-turbo', ['glm-5v-turbo']),
  ...createEntries('zhipu', 'GLM Vision', 'GLM-4.6V', 'zhipu-4.6v', ['glm-4.6v']),
  ...createEntries('zhipu', 'GLM Vision', 'GLM-4.6V FlashX', 'zhipu-4.6v-flashx', ['glm-4.6v-flashx']),
  ...createEntries('zhipu', 'GLM Vision', 'GLM-4.6V Flash', 'zhipu-free', ['glm-4.6v-flash']),
  ...createEntries('zhipu', 'GLM Vision', 'GLM-4.1V Thinking FlashX', 'zhipu-4.1v-thinking-flashx', ['glm-4.1v-thinking-flashx']),
  ...createEntries('zhipu', 'GLM Vision', 'GLM-4.1V Thinking Flash', 'zhipu-free', ['glm-4.1v-thinking-flash']),
  ...createEntries('zhipu', 'GLM Vision', 'GLM-4V Flash', 'zhipu-free', ['glm-4v-flash']),

  ...createEntries('doubao', 'Doubao Seed', 'Doubao Seed Evolving', 'doubao-evolving', [['doubao-seed-evolving', 'alias']]),
  ...createEntries('doubao', 'Doubao Seed 2.1', 'Doubao Seed 2.1 Pro', 'doubao-2.1-pro', [['doubao-seed-2-1-pro-260628', 'snapshot']]),
  ...createEntries('doubao', 'Doubao Seed 2.1', 'Doubao Seed 2.1 Turbo', 'doubao-2.1-turbo', [['doubao-seed-2-1-turbo-260628', 'snapshot']]),
  ...createEntries('doubao', 'Doubao Seed 2.0', 'Doubao Seed 2.0 Pro', 'doubao-2.0-pro', [['doubao-seed-2-0-pro-260215', 'snapshot']]),
  ...createEntries('doubao', 'Doubao Seed 2.0', 'Doubao Seed 2.0 Lite', 'doubao-2.0-lite', [['doubao-seed-2-0-lite-260428', 'snapshot'], ['doubao-seed-2-0-lite-260215', 'snapshot']]),
  ...createEntries('doubao', 'Doubao Seed 2.0', 'Doubao Seed 2.0 Mini', 'doubao-2.0-mini', [['doubao-seed-2-0-mini-260428', 'snapshot'], ['doubao-seed-2-0-mini-260215', 'snapshot']]),
  ...createEntries('doubao', 'Doubao Seed 2.0', 'Doubao Seed 2.0 Code Preview', 'doubao-2.0-code-preview', [['doubao-seed-2-0-code-preview-260215', 'snapshot']]),
  ...createEntries('doubao', 'Doubao Character', 'Doubao Seed Character', 'doubao-character', [['doubao-seed-character-260628', 'snapshot']]),

  ...createEntries('kimi', 'Kimi K3', 'Kimi K3', 'kimi-k3', ['kimi-k3']),
  ...createEntries('kimi', 'Kimi K2.7', 'Kimi K2.7 Code', 'kimi-k2.7-code', ['kimi-k2.7-code']),
  ...createEntries('kimi', 'Kimi K2.7', 'Kimi K2.7 Code Highspeed', 'kimi-k2.7-code-highspeed', ['kimi-k2.7-code-highspeed']),
  ...createEntries('kimi', 'Kimi K2.6', 'Kimi K2.6', 'kimi-k2.6', ['kimi-k2.6']),

  ...createEntries('deepseek', 'DeepSeek V4', 'DeepSeek V4 Flash Vision Exp', 'deepseek-v4-vision', ['deepseek-v4-flash-vision-exp']),
]);

const expectedProviderCounts: Record<OfficialProviderKind, number> = {
  openai: 33,
  anthropic: 13,
  qwen: 53,
  minimax: 1,
  zhipu: 7,
  doubao: 10,
  kimi: 4,
  deepseek: 1,
};

const profilesById = new Map(officialPriceProfiles.map((profile) => [profile.id, profile]));
const entriesByBinding = new Map(
  officialModelCatalog.map((entry) => [
    JSON.stringify([entry.provider, entry.officialBaseUrl, entry.modelId]),
    entry,
  ]),
);

export function validateOfficialModelCatalog(): void {
  if (officialModelCatalog.length !== 122) {
    throw new Error(`官方模型目录应包含 122 个精确 ID，当前为 ${officialModelCatalog.length}`);
  }
  if (profilesById.size !== officialPriceProfiles.length) {
    throw new Error('官方价格 profile ID 不能重复');
  }
  if (entriesByBinding.size !== officialModelCatalog.length) {
    throw new Error('官方模型目录 binding 不能重复');
  }

  for (const profile of officialPriceProfiles) {
    const { pricing } = profile;
    if (
      profile.unit !== OFFICIAL_PRICING_UNIT ||
      profile.verifiedAt !== OFFICIAL_PRICE_VERIFIED_AT ||
      profile.scope.trim().length === 0 ||
      profile.sourceUrls.length === 0 ||
      !Number.isFinite(pricing.inputPerMillion) ||
      pricing.inputPerMillion < 0 ||
      !Number.isFinite(pricing.outputPerMillion) ||
      pricing.outputPerMillion < 0 ||
      !['USD', 'CNY'].includes(pricing.currency) ||
      pricing.version.length === 0 ||
      pricing.version.length > 80
    ) {
      throw new Error(`官方价格 profile 无效：${profile.id}`);
    }
  }

  for (const [provider, expectedCount] of Object.entries(expectedProviderCounts)) {
    const count = officialModelCatalog.filter((entry) => entry.provider === provider).length;
    if (count !== expectedCount) {
      throw new Error(`${provider} 官方模型目录应有 ${expectedCount} 项，当前为 ${count}`);
    }
  }

  for (const entry of officialModelCatalog) {
    const profile = profilesById.get(entry.priceProfileId);
    const expectedCurrency = ['openai', 'anthropic'].includes(entry.provider) ? 'USD' : 'CNY';
    if (
      entry.modelId.trim() !== entry.modelId ||
      entry.modelId.length === 0 ||
      entry.officialBaseUrl !== officialBaseUrls[entry.provider] ||
      profile === undefined ||
      profile.pricing.currency !== expectedCurrency
    ) {
      throw new Error(`官方模型目录 entry 无效：${entry.provider}/${entry.modelId}`);
    }
  }
}

function clonePricing(pricing: PricingConfig): PricingConfig {
  return { ...pricing };
}

function toCandidate(entry: OfficialModelCatalogEntry): OfficialModelCandidate {
  const profile = profilesById.get(entry.priceProfileId);
  if (profile === undefined) throw new Error(`找不到官方价格 profile：${entry.priceProfileId}`);
  return { ...entry, pricing: clonePricing(profile.pricing), unit: profile.unit };
}

export function matchOfficialModelPrice(
  binding: OfficialModelBinding,
): OfficialPriceMatch | null {
  if (binding.provider === 'openai-chat') return null;
  const entry = entriesByBinding.get(
    JSON.stringify([binding.provider, binding.baseUrl, binding.modelId.trim()]),
  );
  if (entry === undefined) return null;
  const profile = profilesById.get(entry.priceProfileId);
  if (profile === undefined) throw new Error(`找不到官方价格 profile：${entry.priceProfileId}`);
  return {
    ...toCandidate(entry),
    verifiedAt: profile.verifiedAt,
    scope: profile.scope,
    sourceUrls: [...profile.sourceUrls],
    ...(profile.reviewBefore === undefined ? {} : { reviewBefore: profile.reviewBefore }),
  };
}

export function listOfficialModelCandidates(
  provider: ProviderKind,
): readonly OfficialModelCandidate[] {
  if (provider === 'openai-chat') return [];
  return officialModelCatalog
    .filter((entry) => entry.provider === provider)
    .map(toCandidate)
    .sort((left, right) =>
      [left.family, left.displayName, left.modelId]
        .join('\u0000')
        .localeCompare([right.family, right.displayName, right.modelId].join('\u0000'), 'en'),
    );
}

validateOfficialModelCatalog();
