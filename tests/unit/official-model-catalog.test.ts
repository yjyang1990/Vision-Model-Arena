import { describe, expect, it } from 'vitest';

import {
  createDefaultModelConfigs,
  modelConfigSchema,
  type ProviderKind,
} from '@/core/model-config';
import {
  listOfficialModelCandidates,
  matchOfficialModelPrice,
  OFFICIAL_PRICE_VERIFIED_AT,
  OFFICIAL_PRICING_UNIT,
  OFFICIAL_PRICING_UNIT_LABEL,
  officialModelCatalog,
  officialPriceProfiles,
  validateOfficialModelCatalog,
} from '@/core/official-model-catalog';
import { calculateCost } from '@/core/pricing';
import { normalizeEndpoint } from '@/infrastructure/security/endpoints';

const expectedProviderCounts: Partial<Record<ProviderKind, number>> = {
  openai: 33,
  anthropic: 13,
  qwen: 53,
  minimax: 1,
  zhipu: 7,
  doubao: 10,
  kimi: 4,
  deepseek: 1,
};

function match(provider: ProviderKind, baseUrl: string, modelId: string) {
  return matchOfficialModelPrice({
    provider,
    baseUrl: normalizeEndpoint(baseUrl).baseUrl,
    modelId,
  });
}

describe('official model catalog', () => {
  it('keeps all 122 exact IDs, provider currencies, and the per-million unit explicit', () => {
    expect(() => validateOfficialModelCatalog()).not.toThrow();
    expect(officialModelCatalog).toHaveLength(122);
    expect(OFFICIAL_PRICE_VERIFIED_AT).toBe('2026-08-22');
    expect(OFFICIAL_PRICING_UNIT).toBe('per_million_tokens');
    expect(OFFICIAL_PRICING_UNIT_LABEL).toBe('/ 1M Tokens');

    for (const [provider, count] of Object.entries(expectedProviderCounts)) {
      expect(officialModelCatalog.filter((entry) => entry.provider === provider)).toHaveLength(
        count,
      );
    }
    for (const profile of officialPriceProfiles) {
      expect(profile.unit).toBe('per_million_tokens');
      expect(profile.verifiedAt).toBe('2026-08-22');
      expect(profile.pricing.version).toContain('官方价 2026-08-22');
    }
    for (const entry of officialModelCatalog) {
      const result = match(entry.provider, entry.officialBaseUrl, entry.modelId);
      expect(result?.modelId).toBe(entry.modelId);
      expect(result?.unit).toBe('per_million_tokens');
      expect(result?.pricing.currency).toBe(
        ['openai', 'anthropic'].includes(entry.provider) ? 'USD' : 'CNY',
      );
    }
  });

  it('matches representative official prices without changing their currency or 1M Token scale', () => {
    expect(match('openai', 'https://api.openai.com/v1/', 'gpt-4.1-mini')?.pricing).toMatchObject({
      inputPerMillion: 0.4,
      outputPerMillion: 1.6,
      currency: 'USD',
    });
    expect(match('anthropic', 'https://api.anthropic.com/', 'claude-sonnet-4-6')?.pricing).toMatchObject({
      inputPerMillion: 3,
      outputPerMillion: 15,
      currency: 'USD',
    });
    expect(match('qwen', 'https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen3-vl-plus')?.pricing).toMatchObject({
      inputPerMillion: 1,
      outputPerMillion: 10,
      currency: 'CNY',
    });
    expect(match('minimax', 'https://api.minimaxi.com/v1', 'MiniMax-M3')?.pricing).toMatchObject({
      inputPerMillion: 2.1,
      outputPerMillion: 8.4,
      currency: 'CNY',
    });
    expect(match('zhipu', 'https://open.bigmodel.cn/api/paas/v4', 'glm-4.6v-flash')?.pricing).toMatchObject({
      inputPerMillion: 0,
      outputPerMillion: 0,
      currency: 'CNY',
    });
    expect(match('doubao', 'https://ark.cn-beijing.volces.com/api/v3', 'doubao-seed-2-0-pro-260215')?.pricing).toMatchObject({
      inputPerMillion: 3.2,
      outputPerMillion: 16,
      currency: 'CNY',
    });
    expect(match('kimi', 'https://api.moonshot.cn/v1', 'kimi-k2.6')?.pricing).toMatchObject({
      inputPerMillion: 6.5,
      outputPerMillion: 27,
      currency: 'CNY',
    });
    expect(match('deepseek', 'https://api.deepseek.com/', 'deepseek-v4-flash-vision-exp')).toMatchObject({
      pricing: { inputPerMillion: 3, outputPerMillion: 9, currency: 'CNY' },
      scope: expect.stringContaining('高峰'),
    });
    expect(match('openai', 'https://api.openai.com/v1', 'gpt-5.6-sol')).toMatchObject({
      reviewBefore: '2026-11-21',
      pricing: { inputPerMillion: 4, outputPerMillion: 20, currency: 'USD' },
    });
  });

  it('requires an exact provider, normalized official URL, and case-sensitive model ID', () => {
    expect(match('openai', 'https://api.openai.com/v1', ' gpt-4.1-mini ')?.modelId).toBe(
      'gpt-4.1-mini',
    );
    expect(match('openai', 'https://api.openai.com/v1/extra', 'gpt-4.1-mini')).toBeNull();
    expect(match('openai', 'https://api.openai.com/v1?region=other', 'gpt-4.1-mini')).toBeNull();
    expect(match('anthropic', 'https://api.anthropic.com', 'gpt-4.1-mini')).toBeNull();
    expect(match('minimax', 'https://api.minimaxi.com/v1', 'minimax-m3')).toBeNull();
    expect(match('openai', 'https://api.openai.com/v1', 'gpt-4.1-mini-custom')).toBeNull();
    expect(match('openai-chat', 'https://api.openai.com/v1', 'gpt-4.1-mini')).toBeNull();
  });

  it('returns stable provider-filtered candidates and detached price objects', () => {
    const qwenCandidates = listOfficialModelCandidates('qwen');
    expect(qwenCandidates).toHaveLength(53);
    expect(qwenCandidates.every((candidate) => candidate.provider === 'qwen')).toBe(true);
    expect(listOfficialModelCandidates('openai-chat')).toEqual([]);
    const sortedKeys = qwenCandidates.map((candidate) =>
      [candidate.family, candidate.displayName, candidate.modelId].join('\u0000'),
    );
    expect(sortedKeys).toEqual([...sortedKeys].sort((left, right) => left.localeCompare(right, 'en')));

    const first = match('openai', 'https://api.openai.com/v1', 'gpt-4.1-mini');
    expect(first).not.toBeNull();
    if (first === null) return;
    first.pricing.inputPerMillion = 999;
    expect(match('openai', 'https://api.openai.com/v1', 'gpt-4.1-mini')?.pricing.inputPerMillion).toBe(
      0.4,
    );
  });

  it('creates official defaults and rejects contradictory price-source combinations', () => {
    const [openai, anthropic] = createDefaultModelConfigs('2026-08-22T00:00:00.000Z');
    expect(openai).toMatchObject({
      pricingSource: 'official',
      pricing: { inputPerMillion: 0.4, outputPerMillion: 1.6, currency: 'USD' },
    });
    expect(anthropic).toMatchObject({
      pricingSource: 'official',
      pricing: { inputPerMillion: 3, outputPerMillion: 15, currency: 'USD' },
    });
    expect(modelConfigSchema.safeParse({ ...openai, pricing: null }).success).toBe(false);
    expect(modelConfigSchema.safeParse({ ...openai, pricingSource: null }).success).toBe(false);
    expect(modelConfigSchema.safeParse({ ...openai, pricing: null, pricingSource: null }).success).toBe(
      true,
    );

    expect(calculateCost({ inputTokens: 1_000_000, outputTokens: 1_000_000 }, openai?.pricing ?? null)).toEqual({
      amount: 2,
      currency: 'USD',
      pricingVersion: openai?.pricing?.version,
    });
  });
});
