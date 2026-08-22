import { describe, expect, it } from 'vitest';

import { openArenaDatabase } from '@/infrastructure/storage/database';
import {
  HISTORY_LIMIT,
  HistoryRepository,
} from '@/infrastructure/storage/history-repository';
import { ModelConfigRepository } from '@/infrastructure/storage/model-config-repository';
import { createModelConfig, createRunSnapshot, createSucceededResult } from '@/../tests/helpers';

function createRepositories() {
  const database = openArenaDatabase(`vision-model-arena-test-${crypto.randomUUID()}`);
  return {
    modelConfigs: new ModelConfigRepository(database),
    history: new HistoryRepository(database),
  };
}

describe('IndexedDB repositories', () => {
  it('persists plaintext model configuration and clears an unchanged old key on Origin change', async () => {
    const { modelConfigs } = createRepositories();
    const original = await modelConfigs.save(createModelConfig());
    expect((await modelConfigs.get(original.id))?.apiKey).toBe('test-secret-key-123456');

    const moved = await modelConfigs.save({
      ...original,
      baseUrl: 'https://other.example.test/v1',
      origin: 'https://other.example.test',
    });
    expect(moved.apiKey).toBe('');
    expect(moved.lastConnectionStatus).toBeNull();

    const replaced = await modelConfigs.save({
      ...moved,
      apiKey: 'new-origin-key-789',
    });
    expect(replaced.apiKey).toBe('new-origin-key-789');
  });

  it('requires a new connection test when credentials or provider change', async () => {
    const { modelConfigs } = createRepositories();
    const saved = await modelConfigs.save(createModelConfig());
    expect(saved.lastConnectionStatus).toBeNull();

    const connected = await modelConfigs.updateConnectionStatus(saved.id, 'connected');
    const keyChanged = await modelConfigs.save({
      ...connected,
      apiKey: 'replacement-secret-key',
    });
    expect(keyChanged.lastConnectionStatus).toBeNull();
    expect(keyChanged.lastTestedAt).toBeNull();

    const reconnected = await modelConfigs.updateConnectionStatus(keyChanged.id, 'connected');
    const providerChanged = await modelConfigs.save({
      ...reconnected,
      provider: 'anthropic',
    });
    expect(providerChanged.lastConnectionStatus).toBeNull();
    expect(providerChanged.lastTestedAt).toBeNull();
  });

  it('persists the DeepSeek provider without changing the IndexedDB schema', async () => {
    const { modelConfigs } = createRepositories();
    const saved = await modelConfigs.save(
      createModelConfig({
        id: 'deepseek-config',
        provider: 'deepseek',
        displayName: 'DeepSeek V4 Vision Exp',
        baseUrl: 'https://api.deepseek.com',
        origin: 'https://api.deepseek.com',
        modelId: 'deepseek-v4-flash-vision-exp',
      }),
    );

    expect(await modelConfigs.get(saved.id)).toMatchObject({
      provider: 'deepseek',
      apiKey: 'test-secret-key-123456',
      modelId: 'deepseek-v4-flash-vision-exp',
    });
  });

  it('keeps only the newest 100 runs and removes associated oldest results', async () => {
    const { history } = createRepositories();
    const config = createModelConfig();
    const start = Date.parse('2026-08-21T00:00:00.000Z');
    for (let index = 0; index <= HISTORY_LIMIT; index += 1) {
      const snapshot = createRunSnapshot(
        `run-${index.toString().padStart(3, '0')}`,
        config,
        new Date(start + index * 1000).toISOString(),
      );
      await history.saveRun(snapshot, createSucceededResult(snapshot));
    }

    const runs = await history.listRuns();
    expect(runs).toHaveLength(HISTORY_LIMIT);
    expect(runs[0]?.id).toBe('run-100');
    expect(runs.at(-1)?.id).toBe('run-001');
    expect(await history.getRun('run-000')).toBeNull();
  });

  it('clears history while preserving model configurations and exports no key or image payload', async () => {
    const { modelConfigs, history } = createRepositories();
    const config = await modelConfigs.save(createModelConfig());
    const snapshot = createRunSnapshot('run-export', config);
    await history.saveRun(snapshot, createSucceededResult(snapshot));

    const exported = await history.exportHistory();
    expect(exported).not.toContain(config.apiKey);
    expect(exported).not.toContain(snapshot.image.base64Payload);
    expect(exported).not.toContain(snapshot.image.dataUrl);
    expect(exported).toContain(snapshot.image.fingerprint);
    expect((await history.getRun(snapshot.runId))?.results[0]?.evaluation).toBe('accurate');

    await history.updateEvaluation(snapshot.runId, config.id, 'omission');
    expect((await history.getRun(snapshot.runId))?.results[0]?.evaluation).toBe('omission');

    await history.clearHistory();
    expect(await history.listRuns()).toEqual([]);
    expect((await modelConfigs.get(config.id))?.apiKey).toBe(config.apiKey);
  });

  it('keeps a non-secret historical model snapshot after its configuration is deleted', async () => {
    const { modelConfigs, history } = createRepositories();
    const config = await modelConfigs.save(createModelConfig());
    const snapshot = createRunSnapshot('run-deleted-config', config);
    await history.saveRun(snapshot, createSucceededResult(snapshot));

    await modelConfigs.delete(config.id);
    expect(await modelConfigs.get(config.id)).toBeNull();
    expect((await history.getRun(snapshot.runId))?.results[0]?.model.displayName).toBe(
      config.displayName,
    );
  });
});
