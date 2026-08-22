import { describe, expect, it } from 'vitest';

import { arenaReducer, initialArenaState } from '@/core/arena/reducer';
import {
  defaultPromptPreset,
  getPromptPreset,
  promptPresets,
} from '@/core/arena/presets';
import {
  defaultMaxOutputTokens,
  isOutputTruncated,
  maxOutputTokenOptions,
} from '@/core/arena/types';
import { calculateCost } from '@/core/pricing';
import {
  getModelReadiness,
  providerKindSchema,
  toNonSecretModelSnapshot,
} from '@/core/model-config';
import { providerPresetGroups, providerPresets } from '@/core/provider-presets';
import { detectImageMediaType, validateImageBytes } from '@/lib/image';
import { createModelConfig, createRunSnapshot } from '@/../tests/helpers';

describe('core contracts', () => {
  it('constructs a non-secret model snapshot by whitelist', () => {
    const snapshot = toNonSecretModelSnapshot(createModelConfig());
    const serialized = JSON.stringify(snapshot);

    expect(serialized).not.toContain('test-secret-key-123456');
    expect(serialized).not.toContain('apiKey');
    expect(snapshot.displayName).toBe('测试视觉模型');
  });

  it('keeps the built-in prompt presets versioned, grounded, and format-specific', () => {
    expect(defaultPromptPreset.id).toBe('open-understanding');
    expect(promptPresets).toHaveLength(3);
    expect(promptPresets.every((preset) => preset.version === 2)).toBe(true);
    expect(promptPresets.every((preset) => preset.prompt.length <= 4000)).toBe(true);

    const openUnderstanding = getPromptPreset('open-understanding').prompt;
    expect(openUnderstanding).toContain('仅依据图片中真实可见的信息');
    expect(openUnderstanding).toContain('区分可见事实与推断');

    const ocr = getPromptPreset('ocr').prompt;
    expect(ocr).toContain('不解释、不翻译、不总结');
    expect(ocr).toContain('[无法辨认]');

    const structuredExtraction = getPromptPreset('structured-extraction').prompt;
    expect(structuredExtraction).toContain('JSON.parse');
    expect(structuredExtraction).toContain('不要使用 Markdown 代码块');
    expect(structuredExtraction).toContain('"content_type"');
  });

  it('keeps official provider presets complete and old provider values compatible', () => {
    expect(providerKindSchema.parse('openai')).toBe('openai');
    expect(providerKindSchema.parse('anthropic')).toBe('anthropic');
    expect(providerPresetGroups[0]?.providers).toEqual([
      'qwen',
      'minimax',
      'zhipu',
      'doubao',
      'kimi',
      'deepseek',
    ]);
    expect(providerPresets.qwen.defaultBaseUrl).toContain('dashscope.aliyuncs.com');
    expect(providerPresets.minimax.defaultModelId).toBe('MiniMax-M3');
    expect(providerPresets.kimi.protocol).toBe('openai-chat');
    expect(providerPresets.deepseek).toMatchObject({
      defaultBaseUrl: 'https://api.deepseek.com',
      defaultModelId: 'deepseek-v4-flash-vision-exp',
      protocol: 'openai-chat',
    });
  });

  it('keeps output options and truncation reasons explicit', () => {
    expect(maxOutputTokenOptions).toEqual([2048, 4096, 8192]);
    expect(defaultMaxOutputTokens).toBe(4096);
    expect(isOutputTruncated('max_tokens')).toBe(true);
    expect(isOutputTruncated('max_output_tokens')).toBe(true);
    expect(isOutputTruncated('completed')).toBe(false);
  });

  it('explains each model readiness blocker from one shared contract', () => {
    expect(getModelReadiness(createModelConfig())).toEqual({
      ready: true,
      code: null,
      reason: '已就绪',
    });
    expect(getModelReadiness(createModelConfig({ enabled: false })).reason).toBe('配置已停用');
    expect(getModelReadiness(createModelConfig({ supportsVision: false })).reason).toBe(
      '未启用图片输入支持',
    );
    expect(getModelReadiness(createModelConfig({ apiKey: '' })).reason).toBe('尚未填写 API Key');
    expect(getModelReadiness(createModelConfig({ lastConnectionStatus: null })).reason).toBe(
      '尚未通过连接测试',
    );
  });

  it('keeps card order stable and isolates model failures', () => {
    const first = createModelConfig({ id: 'first' });
    const second = createModelConfig({ id: 'second', provider: 'anthropic' });
    const snapshot = {
      ...createRunSnapshot('run-order', first),
      models: [toNonSecretModelSnapshot(first), toNonSecretModelSnapshot(second)],
    };
    let state = arenaReducer(initialArenaState, { type: 'run_initialized', snapshot });
    state = arenaReducer(state, {
      type: 'provider_event',
      event: { type: 'model_started', modelConfigId: 'second', atMs: 1 },
    });
    state = arenaReducer(state, {
      type: 'provider_event',
      event: {
        type: 'model_failed',
        modelConfigId: 'second',
        error: {
          code: 'rate_limited',
          message: '请求频率受限',
          httpStatus: 429,
          retryable: true,
        },
        atMs: 20,
      },
    });
    state = arenaReducer(state, {
      type: 'provider_event',
      event: { type: 'model_started', modelConfigId: 'first', atMs: 2 },
    });
    state = arenaReducer(state, {
      type: 'provider_event',
      event: { type: 'model_text_delta', modelConfigId: 'first', text: '成功', atMs: 30 },
    });
    state = arenaReducer(state, {
      type: 'provider_event',
      event: {
        type: 'model_completed',
        modelConfigId: 'first',
        finishReason: 'completed',
        atMs: 50,
      },
    });
    state = arenaReducer(state, {
      type: 'provider_event',
      event: { type: 'model_text_delta', modelConfigId: 'first', text: '不应追加', atMs: 60 },
    });

    expect(state.order).toEqual(['first', 'second']);
    expect(state.results.first?.status).toBe('succeeded');
    expect(state.results.first?.text).toBe('成功');
    expect(state.results.first?.ttftMs).toBe(30);
    expect(state.results.second?.status).toBe('failed');
  });

  it('only calculates cost when both usage and versioned pricing exist', () => {
    expect(calculateCost({ inputTokens: null, outputTokens: null }, null)).toBeNull();
    expect(
      calculateCost(
        { inputTokens: 1_000_000, outputTokens: 500_000 },
        { inputPerMillion: 2, outputPerMillion: 8, currency: 'USD', version: '2026-08' },
      ),
    ).toEqual({ amount: 6, currency: 'USD', pricingVersion: '2026-08' });
  });

  it('validates MIME against image magic bytes', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectImageMediaType(png)).toBe('image/png');
    const file = { size: png.byteLength, type: 'image/png' } as File;
    expect(validateImageBytes(file, png)).toBe('image/png');
    expect(() => validateImageBytes({ ...file, type: 'image/jpeg' }, png)).toThrow(
      '图片格式与文件内容不一致',
    );
  });
});
