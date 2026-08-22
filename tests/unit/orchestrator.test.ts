import { describe, expect, it, vi } from 'vitest';

import type { NormalizedModelEvent } from '@/core/arena/types';
import { ArenaOrchestrator } from '@/features/arena/orchestrator';
import type {
  ProviderRunInput,
  VisionProviderAdapter,
} from '@/infrastructure/providers/contracts';
import type { ProviderAdapterRegistry } from '@/infrastructure/providers/registry';
import { openArenaDatabase } from '@/infrastructure/storage/database';
import { HistoryRepository } from '@/infrastructure/storage/history-repository';
import { createModelConfig } from '@/../tests/helpers';

function createAdapterRegistry(adapter: VisionProviderAdapter): ProviderAdapterRegistry {
  return {
    openai: adapter,
    anthropic: adapter,
    qwen: adapter,
    minimax: adapter,
    zhipu: adapter,
    doubao: adapter,
    kimi: adapter,
    deepseek: adapter,
    'openai-chat': adapter,
  };
}

describe('ArenaOrchestrator', () => {
  it('encodes once, starts models concurrently, preserves shared input, and isolates failure', async () => {
    const calls: ProviderRunInput[] = [];
    let failedModelAttempts = 0;
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const adapter: VisionProviderAdapter = {
      async *stream(input): AsyncIterable<NormalizedModelEvent> {
        calls.push(input);
        await gate;
        if (input.config.id === 'model-b' && failedModelAttempts === 0) {
          failedModelAttempts += 1;
          yield {
            type: 'model_failed',
            modelConfigId: input.config.id,
            error: {
              code: 'rate_limited',
              message: '受限',
              httpStatus: 429,
              retryable: true,
            },
            atMs: 40,
          };
          return;
        }
        yield {
          type: 'model_text_delta',
          modelConfigId: input.config.id,
          text: '完',
          atMs: 20,
        };
        yield {
          type: 'model_text_delta',
          modelConfigId: input.config.id,
          text: '成',
          atMs: 21,
        };
        yield {
          type: 'model_completed',
          modelConfigId: input.config.id,
          finishReason: 'completed',
          atMs: 50,
        };
      },
      testConnection: vi.fn(),
    };
    const adapters = createAdapterRegistry(adapter);
    const history = new HistoryRepository(
      openArenaDatabase(`orchestrator-test-${crypto.randomUUID()}`),
    );
    const encodeImage = vi.fn(() =>
      Promise.resolve({
        mediaType: 'image/png' as const,
        dataUrl: 'data:image/png;base64,same-image',
        base64Payload: 'same-image',
        fingerprint: 'fingerprint',
      }),
    );
    const actions: string[] = [];
    const orchestrator = new ArenaOrchestrator({
      adapters,
      historyRepository: history,
      encodeImage,
      onAction: (action) => actions.push(action.type),
    });
    const first = createModelConfig({ id: 'model-a' });
    const second = createModelConfig({ id: 'model-b', provider: 'anthropic' });
    const running = orchestrator.start({
      file: {} as File,
      prompt: '完全相同的提示词',
      presetId: 'open-understanding',
      presetVersion: 1,
      maxOutputTokens: 2048,
      configs: [first, second],
    });
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    release?.();
    await running;

    expect(encodeImage).toHaveBeenCalledTimes(1);
    expect(calls.map((call) => call.prompt)).toEqual([
      '完全相同的提示词',
      '完全相同的提示词',
    ]);
    expect(calls[0]?.image.base64Payload).toBe(calls[1]?.image.base64Payload);
    expect(orchestrator.getState().order).toEqual(['model-a', 'model-b']);
    expect(orchestrator.getState().results['model-a']?.status).toBe('succeeded');
    expect(orchestrator.getState().results['model-a']?.text).toBe('完成');
    expect(orchestrator.getState().results['model-b']?.status).toBe('failed');
    expect(actions).toContain('run_settled');

    await orchestrator.retry('model-b');
    expect(orchestrator.getState().results['model-b']?.status).toBe('succeeded');
    expect(orchestrator.getState().results['model-b']?.attempt).toBe(2);
    expect(calls.at(-1)?.prompt).toBe('完全相同的提示词');
    expect(calls.at(-1)?.image.base64Payload).toBe('same-image');
  });

  it('marks independent model attempts as timed out without hanging the run', async () => {
    const adapter: VisionProviderAdapter = {
      async *stream(_input, signal): AsyncIterable<NormalizedModelEvent> {
        await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
        yield* [];
      },
      testConnection: vi.fn(),
    };
    const history = new HistoryRepository(
      openArenaDatabase(`orchestrator-timeout-${crypto.randomUUID()}`),
    );
    const orchestrator = new ArenaOrchestrator({
      adapters: createAdapterRegistry(adapter),
      historyRepository: history,
      timeoutMs: 10,
      encodeImage: () =>
        Promise.resolve({
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,timeout',
          base64Payload: 'timeout',
          fingerprint: 'timeout',
        }),
      onAction: () => undefined,
    });
    await orchestrator.start({
      file: {} as File,
      prompt: '超时测试',
      presetId: 'open-understanding',
      presetVersion: 1,
      maxOutputTokens: 2048,
      configs: [
        createModelConfig({ id: 'timeout-a' }),
        createModelConfig({ id: 'timeout-b', provider: 'anthropic' }),
      ],
    });
    expect(orchestrator.getState().results['timeout-a']?.status).toBe('timed_out');
    expect(orchestrator.getState().results['timeout-b']?.status).toBe('timed_out');
  });

  it('stays running while a retry overlaps the unfinished original batch', async () => {
    let retryAttempts = 0;
    let releaseSibling: (() => void) | undefined;
    let releaseRetry: (() => void) | undefined;
    const siblingGate = new Promise<void>((resolve) => {
      releaseSibling = resolve;
    });
    const retryGate = new Promise<void>((resolve) => {
      releaseRetry = resolve;
    });
    const adapter: VisionProviderAdapter = {
      async *stream(input): AsyncIterable<NormalizedModelEvent> {
        if (input.config.id === 'retry-model') {
          retryAttempts += 1;
          if (retryAttempts === 1) {
            yield {
              type: 'model_failed',
              modelConfigId: input.config.id,
              error: {
                code: 'rate_limited',
                message: '首次失败',
                httpStatus: 429,
                retryable: true,
              },
              atMs: 10,
            };
            return;
          }
          await retryGate;
        } else {
          await siblingGate;
        }
        yield {
          type: 'model_completed',
          modelConfigId: input.config.id,
          finishReason: 'completed',
          atMs: 30,
        };
      },
      testConnection: vi.fn(),
    };
    const orchestrator = new ArenaOrchestrator({
      adapters: createAdapterRegistry(adapter),
      historyRepository: new HistoryRepository(
        openArenaDatabase(`orchestrator-overlap-${crypto.randomUUID()}`),
      ),
      encodeImage: () =>
        Promise.resolve({
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,overlap',
          base64Payload: 'overlap',
          fingerprint: 'overlap',
        }),
      onAction: () => undefined,
    });
    const startPromise = orchestrator.start({
      file: {} as File,
      prompt: '并发重试测试',
      presetId: 'open-understanding',
      presetVersion: 1,
      maxOutputTokens: 2048,
      configs: [
        createModelConfig({ id: 'sibling-model' }),
        createModelConfig({ id: 'retry-model', provider: 'anthropic' }),
      ],
    });

    await vi.waitFor(() =>
      expect(orchestrator.getState().results['retry-model']?.status).toBe('failed'),
    );
    const retryPromise = orchestrator.retry('retry-model');
    await vi.waitFor(() =>
      expect(orchestrator.getState().results['retry-model']?.status).toBe('connecting'),
    );
    releaseSibling?.();
    await startPromise;

    expect(orchestrator.getState().running).toBe(true);
    expect(orchestrator.getState().results['retry-model']?.status).toBe('connecting');

    releaseRetry?.();
    await retryPromise;
    expect(orchestrator.getState().running).toBe(false);
    expect(orchestrator.getState().results['retry-model']?.status).toBe('succeeded');
  });
});
