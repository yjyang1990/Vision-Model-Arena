import type { PricingConfig } from '@/core/model-config';

export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface CostSnapshot {
  amount: number;
  currency: string;
  pricingVersion: string;
}

export function calculateCost(
  usage: TokenUsage,
  pricing: PricingConfig | null,
): CostSnapshot | null {
  if (pricing === null || usage.inputTokens === null || usage.outputTokens === null) {
    return null;
  }

  return {
    amount:
      (usage.inputTokens * pricing.inputPerMillion +
        usage.outputTokens * pricing.outputPerMillion) /
      1_000_000,
    currency: pricing.currency,
    pricingVersion: pricing.version,
  };
}
