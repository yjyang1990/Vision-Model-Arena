import { arenaReducer, initialArenaState, type ArenaAction } from '@/core/arena/reducer';
import type { PromptPresetId } from '@/core/arena/presets';
import type {
  ArenaRunSnapshot,
  ArenaState,
  MaxOutputTokens,
  NormalizedModelEvent,
} from '@/core/arena/types';
import { toNonSecretModelSnapshot, type ModelConfig } from '@/core/model-config';
import type { ProviderAdapterRegistry } from '@/infrastructure/providers/registry';
import { sanitizeProviderError } from '@/infrastructure/providers/errors';
import type { HistoryRepository } from '@/infrastructure/storage/history-repository';
import { encodeImageFile } from '@/lib/image';

export interface StartArenaInput {
  file: File;
  prompt: string;
  presetId: PromptPresetId;
  presetVersion: number;
  maxOutputTokens: MaxOutputTokens;
  configs: ModelConfig[];
}

export interface ArenaOrchestratorOptions {
  adapters: ProviderAdapterRegistry;
  historyRepository: HistoryRepository;
  onAction: (action: ArenaAction) => void;
  timeoutMs?: number;
  now?: () => number;
  encodeImage?: typeof encodeImageFile;
}

type AbortReason = 'cancelled' | 'timeout';

export class ArenaOrchestrator {
  private readonly adapters: ProviderAdapterRegistry;
  private readonly historyRepository: HistoryRepository;
  private readonly onAction: (action: ArenaAction) => void;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  private readonly encodeImage: typeof encodeImageFile;
  private state: ArenaState = initialArenaState;
  private snapshot: ArenaRunSnapshot | null = null;
  private readonly executionConfigs = new Map<string, ModelConfig>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly abortReasons = new Map<string, AbortReason>();
  private readonly pendingDeltas = new Map<string, { text: string; atMs: number }>();
  private readonly deltaTimers = new Map<string, number>();

  constructor(options: ArenaOrchestratorOptions) {
    this.adapters = options.adapters;
    this.historyRepository = options.historyRepository;
    this.onAction = options.onAction;
    this.timeoutMs = options.timeoutMs ?? 90_000;
    this.now = options.now ?? (() => performance.now());
    this.encodeImage = options.encodeImage ?? encodeImageFile;
  }

  getState(): ArenaState {
    return this.state;
  }

  async start(input: StartArenaInput): Promise<void> {
    if (this.controllers.size > 0) {
      throw new Error('当前已有模型正在运行');
    }
    if (input.configs.length < 2) {
      throw new Error('请至少选择两个可用模型');
    }
    if (input.prompt.trim().length === 0) {
      throw new Error('识别指令不能为空');
    }

    const image = await this.encodeImage(input.file);
    const snapshot: ArenaRunSnapshot = {
      runId: crypto.randomUUID(),
      image,
      prompt: input.prompt,
      presetId: input.presetId,
      presetVersion: input.presetVersion,
      maxOutputTokens: input.maxOutputTokens,
      models: input.configs.map(toNonSecretModelSnapshot),
      startedAt: new Date().toISOString(),
    };
    this.snapshot = snapshot;
    this.executionConfigs.clear();
    for (const config of input.configs) {
      this.executionConfigs.set(config.id, { ...config });
    }
    this.dispatch({ type: 'run_initialized', snapshot });
    const sharedStartedAtMs = this.now();
    await Promise.allSettled(
      input.configs.map((config) => this.runModel(config, snapshot, sharedStartedAtMs)),
    );
    if (this.controllers.size === 0) {
      this.dispatch({ type: 'run_settled' });
      await this.persistCurrentRun();
    }
  }

  async retry(modelConfigId: string): Promise<void> {
    const config = this.executionConfigs.get(modelConfigId);
    if (!this.snapshot || !config) {
      throw new Error('原图未保留，无法重试该模型');
    }
    if (this.controllers.has(modelConfigId)) {
      return;
    }
    this.dispatch({ type: 'retry_queued', modelConfigId });
    await this.runModel(config, this.snapshot, this.now());
    if (this.controllers.size === 0) {
      this.dispatch({ type: 'run_settled' });
      await this.persistCurrentRun();
    }
  }

  cancelModel(modelConfigId: string): void {
    const controller = this.controllers.get(modelConfigId);
    if (!controller) return;
    this.abortReasons.set(modelConfigId, 'cancelled');
    controller.abort();
  }

  cancelAll(): void {
    for (const modelConfigId of this.controllers.keys()) {
      this.cancelModel(modelConfigId);
    }
  }

  clear(): void {
    this.cancelAll();
    for (const timer of this.deltaTimers.values()) window.clearTimeout(timer);
    this.deltaTimers.clear();
    this.pendingDeltas.clear();
    this.snapshot = null;
    this.executionConfigs.clear();
    this.dispatch({ type: 'run_cleared' });
  }

  dispose(): void {
    this.clear();
  }

  private dispatch(action: ArenaAction): void {
    this.state = arenaReducer(this.state, action);
    this.onAction(action);
  }

  private async runModel(
    config: ModelConfig,
    snapshot: ArenaRunSnapshot,
    startedAtMs: number,
  ): Promise<void> {
    const controller = new AbortController();
    this.controllers.set(config.id, controller);
    this.abortReasons.delete(config.id);
    const timer = window.setTimeout(() => {
      this.abortReasons.set(config.id, 'timeout');
      controller.abort();
    }, this.timeoutMs);
    this.emit({
      type: 'model_started',
      modelConfigId: config.id,
      atMs: this.now() - startedAtMs,
    });
    let reachedTerminal = false;

    try {
      const adapter = this.adapters[config.provider];
      for await (const event of adapter.stream(
        {
          config,
          image: snapshot.image,
          prompt: snapshot.prompt,
          maxOutputTokens: snapshot.maxOutputTokens,
          startedAtMs,
          now: this.now,
        },
        controller.signal,
      )) {
        if (controller.signal.aborted) continue;
        this.emit(event);
        reachedTerminal =
          event.type === 'model_completed' || event.type === 'model_failed' || reachedTerminal;
      }
      if (!controller.signal.aborted && !reachedTerminal) {
        this.emit({
          type: 'model_failed',
          modelConfigId: config.id,
          error: {
            code: 'protocol_mismatch',
            message: '模型流在返回完成事件前结束',
            httpStatus: null,
            retryable: true,
          },
          atMs: this.now() - startedAtMs,
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.emit({
          type: 'model_failed',
          modelConfigId: config.id,
          error: sanitizeProviderError(error, [config.apiKey]),
          atMs: this.now() - startedAtMs,
        });
      }
    } finally {
      window.clearTimeout(timer);
      if (controller.signal.aborted) {
        const eventType =
          this.abortReasons.get(config.id) === 'timeout'
            ? 'model_timed_out'
            : 'model_cancelled';
        this.emit({
          type: eventType,
          modelConfigId: config.id,
          atMs: this.now() - startedAtMs,
        });
      }
      this.controllers.delete(config.id);
      this.abortReasons.delete(config.id);
    }
  }

  private emit(event: NormalizedModelEvent): void {
    if (event.type === 'model_text_delta') {
      const pending = this.pendingDeltas.get(event.modelConfigId);
      this.pendingDeltas.set(event.modelConfigId, {
        text: (pending?.text ?? '') + event.text,
        atMs: pending?.atMs ?? event.atMs,
      });
      if (!this.deltaTimers.has(event.modelConfigId)) {
        const timer = window.setTimeout(() => {
          this.deltaTimers.delete(event.modelConfigId);
          this.flushDelta(event.modelConfigId);
        }, 50);
        this.deltaTimers.set(event.modelConfigId, timer);
      }
      return;
    }
    this.flushDelta(event.modelConfigId);
    this.dispatch({ type: 'provider_event', event });
  }

  private flushDelta(modelConfigId: string): void {
    const pending = this.pendingDeltas.get(modelConfigId);
    if (!pending) return;
    const timer = this.deltaTimers.get(modelConfigId);
    if (timer !== undefined) window.clearTimeout(timer);
    this.deltaTimers.delete(modelConfigId);
    this.pendingDeltas.delete(modelConfigId);
    this.dispatch({
      type: 'provider_event',
      event: {
        type: 'model_text_delta',
        modelConfigId,
        text: pending.text,
        atMs: pending.atMs,
      },
    });
  }

  private async persistCurrentRun(): Promise<void> {
    if (!this.snapshot) return;
    try {
      await this.historyRepository.saveRun(this.snapshot, this.state.results);
    } catch {
      this.dispatch({ type: 'history_failed', message: '本地历史保存失败，当前结果仍可查看' });
    }
  }
}
