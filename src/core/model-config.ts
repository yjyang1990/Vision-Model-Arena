import { z } from 'zod';

import { matchOfficialModelPrice } from '@/core/official-model-catalog';
import { providerPresets } from '@/core/provider-presets';

export const providerKindSchema = z.enum([
  'openai',
  'anthropic',
  'qwen',
  'minimax',
  'zhipu',
  'doubao',
  'kimi',
  'deepseek',
  'openai-chat',
]);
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

export const pricingSourceSchema = z.enum(['official', 'custom']);
export type PricingSource = z.infer<typeof pricingSourceSchema>;

const modelConfigShape = {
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
};

export const persistedModelConfigSchema = z.object({
  ...modelConfigShape,
  pricingSource: pricingSourceSchema.nullable().optional(),
});
export type PersistedModelConfig = z.infer<typeof persistedModelConfigSchema>;

export const modelConfigSchema = z
  .object({
    ...modelConfigShape,
    pricingSource: pricingSourceSchema.nullable(),
  })
  .superRefine((config, context) => {
    if (config.pricing === null && config.pricingSource !== null) {
      context.addIssue({
        code: 'custom',
        message: '未配置价格时，价格来源必须为空',
        path: ['pricingSource'],
      });
    }
    if (config.pricing !== null && config.pricingSource === null) {
      context.addIssue({
        code: 'custom',
        message: '已配置价格时，必须标明官方默认或用户自定义来源',
        path: ['pricingSource'],
      });
    }
  });
export type ModelConfig = z.infer<typeof modelConfigSchema>;

export type ModelReadinessCode =
  | 'disabled'
  | 'vision_unsupported'
  | 'missing_api_key'
  | 'not_tested'
  | 'connection_failed';

export type ModelReadiness =
  | { ready: true; code: null; reason: '已就绪' }
  | { ready: false; code: ModelReadinessCode; reason: string };

const connectionFailureReasons: Record<Exclude<ConnectionStatus, 'connected'>, string> = {
  invalid_key: 'API Key 无效',
  cors_blocked: 'API 端点拒绝浏览器跨域请求',
  cors_or_network: '连接测试遇到网络或跨域错误',
  protocol_mismatch: 'API 协议与当前适配器不兼容',
  model_unavailable: '模型不可用或模型 ID 不正确',
  rate_limited: '连接测试被请求频率限制',
  timeout: '连接测试超时',
};

export function getModelReadiness(config: ModelConfig): ModelReadiness {
  if (!config.enabled) return { ready: false, code: 'disabled', reason: '配置已停用' };
  if (!config.supportsVision) {
    return { ready: false, code: 'vision_unsupported', reason: '未启用图片输入支持' };
  }
  if (config.apiKey.length === 0) {
    return { ready: false, code: 'missing_api_key', reason: '尚未填写 API Key' };
  }
  if (config.lastConnectionStatus === null) {
    return { ready: false, code: 'not_tested', reason: '尚未通过连接测试' };
  }
  if (config.lastConnectionStatus !== 'connected') {
    return {
      ready: false,
      code: 'connection_failed',
      reason: connectionFailureReasons[config.lastConnectionStatus],
    };
  }
  return { ready: true, code: null, reason: '已就绪' };
}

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
  const openai = providerPresets.openai;
  const anthropic = providerPresets.anthropic;
  const openaiPrice = matchOfficialModelPrice({
    provider: openai.provider,
    baseUrl: openai.defaultBaseUrl,
    modelId: openai.defaultModelId,
  });
  const anthropicPrice = matchOfficialModelPrice({
    provider: anthropic.provider,
    baseUrl: anthropic.defaultBaseUrl,
    modelId: anthropic.defaultModelId,
  });
  if (openaiPrice === null || anthropicPrice === null) {
    throw new Error('内置模型必须匹配官方价格目录');
  }
  return [
    {
      id: 'preset-openai',
      provider: 'openai',
      displayName: openai.defaultDisplayName,
      baseUrl: openai.defaultBaseUrl,
      origin: 'https://api.openai.com',
      apiKey: '',
      modelId: openai.defaultModelId,
      supportsVision: true,
      enabled: true,
      lastConnectionStatus: null,
      lastTestedAt: null,
      pricing: openaiPrice.pricing,
      pricingSource: 'official',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'preset-anthropic',
      provider: 'anthropic',
      displayName: anthropic.defaultDisplayName,
      baseUrl: anthropic.defaultBaseUrl,
      origin: 'https://api.anthropic.com',
      apiKey: '',
      modelId: anthropic.defaultModelId,
      supportsVision: true,
      enabled: true,
      lastConnectionStatus: null,
      lastTestedAt: null,
      pricing: anthropicPrice.pricing,
      pricingSource: 'official',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
