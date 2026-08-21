import { z } from 'zod';

export const providerKindSchema = z.enum(['openai', 'anthropic']);
export type ProviderKind = z.infer<typeof providerKindSchema>;

export const connectionStatusSchema = z.enum([
  'connected',
  'invalid_key',
  'cors_blocked',
  'cors_or_network',
  'protocol_mismatch',
  'model_unavailable',
  'rate_limited',
  'timeout',
]);
export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;

export const pricingConfigSchema = z.object({
  inputPerMillion: z.number().nonnegative(),
  outputPerMillion: z.number().nonnegative(),
  currency: z.string().trim().min(1).max(8),
  version: z.string().trim().min(1).max(80),
});
export type PricingConfig = z.infer<typeof pricingConfigSchema>;

export const modelConfigSchema = z.object({
  id: z.string().min(1),
  provider: providerKindSchema,
  displayName: z.string().trim().min(1).max(80),
  baseUrl: z.url().startsWith('https://'),
  origin: z.url().startsWith('https://'),
  apiKey: z.string(),
  modelId: z.string().trim().min(1).max(160),
  supportsVision: z.boolean(),
  enabled: z.boolean(),
  lastConnectionStatus: connectionStatusSchema.nullable(),
  lastTestedAt: z.string().datetime().nullable(),
  pricing: pricingConfigSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ModelConfig = z.infer<typeof modelConfigSchema>;

export type ModelConfigDraft = Omit<
  ModelConfig,
  'id' | 'origin' | 'createdAt' | 'updatedAt' | 'lastConnectionStatus' | 'lastTestedAt'
>;

export interface NonSecretModelSnapshot {
  id: string;
  provider: ProviderKind;
  displayName: string;
  baseUrl: string;
  origin: string;
  modelId: string;
  supportsVision: boolean;
  pricing: PricingConfig | null;
}

export function toNonSecretModelSnapshot(config: ModelConfig): NonSecretModelSnapshot {
  return {
    id: config.id,
    provider: config.provider,
    displayName: config.displayName,
    baseUrl: config.baseUrl,
    origin: config.origin,
    modelId: config.modelId,
    supportsVision: config.supportsVision,
    pricing: config.pricing,
  };
}

export function createDefaultModelConfigs(now = new Date().toISOString()): ModelConfig[] {
  return [
    {
      id: 'preset-openai',
      provider: 'openai',
      displayName: 'GPT-4.1 mini',
      baseUrl: 'https://api.openai.com/v1',
      origin: 'https://api.openai.com',
      apiKey: '',
      modelId: 'gpt-4.1-mini',
      supportsVision: true,
      enabled: true,
      lastConnectionStatus: null,
      lastTestedAt: null,
      pricing: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'preset-anthropic',
      provider: 'anthropic',
      displayName: 'Claude Sonnet',
      baseUrl: 'https://api.anthropic.com',
      origin: 'https://api.anthropic.com',
      apiKey: '',
      modelId: 'claude-sonnet-4-6',
      supportsVision: true,
      enabled: true,
      lastConnectionStatus: null,
      lastTestedAt: null,
      pricing: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
