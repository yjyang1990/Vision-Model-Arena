import type { ArenaRunSnapshot, ModelResultState } from '@/core/arena/types';
import type { ModelConfig } from '@/core/model-config';

export function createModelConfig(overrides: Partial<ModelConfig> = {}): ModelConfig {
  const now = '2026-08-21T00:00:00.000Z';
  return {
    id: 'model-openai',
    provider: 'openai',
    displayName: '测试视觉模型',
    baseUrl: 'https://api.example.test/v1',
    origin: 'https://api.example.test',
    apiKey: 'test-secret-key-123456',
    modelId: 'vision-test-1',
    supportsVision: true,
    enabled: true,
    lastConnectionStatus: 'connected',
    lastTestedAt: now,
    pricing: null,
    pricingSource: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function createRunSnapshot(
  id: string,
  config: ModelConfig,
  createdAt = '2026-08-21T00:00:00.000Z',
): ArenaRunSnapshot {
  return {
    runId: id,
    image: {
      mediaType: 'image/png',
      dataUrl: 'data:image/png;base64,not-persisted',
      base64Payload: 'not-persisted',
      fingerprint: `fingerprint-${id}`,
    },
    prompt: `提示词 ${id}`,
    presetId: 'open-understanding',
    presetVersion: 1,
    maxOutputTokens: 2048,
    models: [
      {
        id: config.id,
        provider: config.provider,
        displayName: config.displayName,
        baseUrl: config.baseUrl,
        origin: config.origin,
        modelId: config.modelId,
        supportsVision: config.supportsVision,
        pricing: config.pricing,
      },
    ],
    startedAt: createdAt,
  };
}

export function createSucceededResult(
  snapshot: ArenaRunSnapshot,
): Record<string, ModelResultState> {
  const model = snapshot.models[0]!;
  return {
    [model.id]: {
      model,
      ordinal: 0,
      attempt: 1,
      status: 'succeeded',
      text: '模型输出',
      ttftMs: 120,
      totalMs: 340,
      usage: { inputTokens: 10, outputTokens: 20 },
      cost: null,
      finishReason: 'completed',
      error: null,
      evaluation: 'accurate',
    },
  };
}
