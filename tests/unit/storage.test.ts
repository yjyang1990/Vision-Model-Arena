import { describe, expect, it } from 'vitest';

import {
  openArenaDatabase,
  requestToPromise,
  storeNames,
  transactionToPromise,
} from '@/infrastructure/storage/database';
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

async function putRawModelConfig(database: Promise<IDBDatabase>, record: unknown): Promise<void> {
  const db = await database;
  const transaction = db.transaction(storeNames.modelConfigs, 'readwrite');
  transaction.objectStore(storeNames.modelConfigs).put(record);
  await transactionToPromise(transaction);
}

async function getRawModelConfig(
  database: Promise<IDBDatabase>,
  id: string,
): Promise<unknown> {
  const db = await database;
  const transaction = db.transaction(storeNames.modelConfigs, 'readonly');
  return requestToPromise<unknown>(transaction.objectStore(storeNames.modelConfigs).get(id));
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

  it('creates official-priced defaults and keeps reconciliation idempotent', async () => {
    const database = openArenaDatabase(`vision-model-arena-test-${crypto.randomUUID()}`);
    const modelConfigs = new ModelConfigRepository(database);

    const first = await modelConfigs.ensureDefaults();
    expect(first).toHaveLength(2);
    expect(first[0]).toMatchObject({
      modelId: 'gpt-4.1-mini',
      pricingSource: 'official',
      pricing: { inputPerMillion: 0.4, outputPerMillion: 1.6, currency: 'USD' },
    });
    expect(first[1]).toMatchObject({
      modelId: 'claude-sonnet-4-6',
      pricingSource: 'official',
      pricing: { inputPerMillion: 3, outputPerMillion: 15, currency: 'USD' },
    });
    expect(await modelConfigs.ensureDefaults()).toEqual(first);
  });

  it('autofills a matching legacy null price and persists its official source', async () => {
    const database = openArenaDatabase(`vision-model-arena-test-${crypto.randomUUID()}`);
    const modelConfigs = new ModelConfigRepository(database);
    const current = createModelConfig({
      id: 'legacy-official-null',
      baseUrl: 'https://api.openai.com/v1/',
      origin: 'https://api.openai.com',
      modelId: 'gpt-4.1-mini',
      pricing: null,
      pricingSource: null,
    });
    const { pricingSource, ...legacy } = current;
    expect(pricingSource).toBeNull();
    await putRawModelConfig(database, legacy);

    expect((await modelConfigs.list())[0]).toMatchObject({
      pricingSource: 'official',
      pricing: { inputPerMillion: 0.4, outputPerMillion: 1.6, currency: 'USD' },
    });
    await modelConfigs.ensureDefaults();
    expect(await getRawModelConfig(database, current.id)).toMatchObject({
      pricingSource: 'official',
      pricing: { inputPerMillion: 0.4, outputPerMillion: 1.6, currency: 'USD' },
    });
  });

  it('treats a non-null legacy price as custom and never overwrites it', async () => {
    const database = openArenaDatabase(`vision-model-arena-test-${crypto.randomUUID()}`);
    const modelConfigs = new ModelConfigRepository(database);
    const customPricing = {
      inputPerMillion: 88,
      outputPerMillion: 99,
      currency: 'USD',
      version: '企业采购价',
    };
    const current = createModelConfig({
      id: 'legacy-custom-price',
      baseUrl: 'https://api.openai.com/v1',
      origin: 'https://api.openai.com',
      modelId: 'gpt-4.1-mini',
      pricing: customPricing,
      pricingSource: 'custom',
    });
    const { pricingSource, ...legacy } = current;
    expect(pricingSource).toBe('custom');
    await putRawModelConfig(database, legacy);

    const [reconciled] = await modelConfigs.ensureDefaults();
    expect(reconciled).toMatchObject({ pricingSource: 'custom', pricing: customPricing });
    expect(await modelConfigs.ensureDefaults()).toEqual([reconciled]);
  });

  it('preserves an explicit price opt-out and a user-customized official binding', async () => {
    const database = openArenaDatabase(`vision-model-arena-test-${crypto.randomUUID()}`);
    const modelConfigs = new ModelConfigRepository(database);
    const optedOut = await modelConfigs.save(
      createModelConfig({
        id: 'explicit-price-opt-out',
        baseUrl: 'https://api.openai.com/v1',
        origin: 'https://api.openai.com',
        modelId: 'gpt-4.1-mini',
        pricing: null,
        pricingSource: null,
      }),
    );
    const custom = await modelConfigs.save(
      createModelConfig({
        id: 'current-custom-price',
        baseUrl: 'https://api.openai.com/v1',
        origin: 'https://api.openai.com',
        modelId: 'gpt-4.1-mini',
        pricing: {
          inputPerMillion: 0.25,
          outputPerMillion: 1,
          currency: 'USD',
          version: '合同价',
        },
        pricingSource: 'custom',
      }),
    );

    await modelConfigs.ensureDefaults();
    expect(await modelConfigs.get(optedOut.id)).toMatchObject({ pricing: null, pricingSource: null });
    expect(await modelConfigs.get(custom.id)).toMatchObject({
      pricingSource: 'custom',
      pricing: { inputPerMillion: 0.25, outputPerMillion: 1, version: '合同价' },
    });
  });

  it('refreshes official prices, clears stale official bindings, and enforces saves', async () => {
    const database = openArenaDatabase(`vision-model-arena-test-${crypto.randomUUID()}`);
    const modelConfigs = new ModelConfigRepository(database);
    const stalePrice = {
      inputPerMillion: 999,
      outputPerMillion: 999,
      currency: 'USD',
      version: '过期官方价',
    };
    await putRawModelConfig(
      database,
      createModelConfig({
        id: 'stale-official-price',
        baseUrl: 'https://api.openai.com/v1',
        origin: 'https://api.openai.com',
        modelId: 'gpt-4.1-mini',
        pricing: stalePrice,
        pricingSource: 'official',
      }),
    );
    await putRawModelConfig(
      database,
      createModelConfig({
        id: 'stale-official-binding',
        modelId: 'not-in-official-catalog',
        pricing: stalePrice,
        pricingSource: 'official',
      }),
    );

    const reconciled = await modelConfigs.ensureDefaults();
    expect(reconciled.find((config) => config.id === 'stale-official-price')).toMatchObject({
      pricingSource: 'official',
      pricing: { inputPerMillion: 0.4, outputPerMillion: 1.6 },
    });
    expect(reconciled.find((config) => config.id === 'stale-official-binding')).toMatchObject({
      pricing: null,
      pricingSource: null,
    });

    const saved = await modelConfigs.save(
      createModelConfig({
        id: 'save-official-price',
        baseUrl: 'https://api.openai.com/v1',
        origin: 'https://api.openai.com',
        modelId: 'gpt-4.1-mini',
        pricing: stalePrice,
        pricingSource: 'official',
      }),
    );
    expect(saved.pricing).toMatchObject({ inputPerMillion: 0.4, outputPerMillion: 1.6 });
    await expect(
      modelConfigs.save(
        createModelConfig({
          id: 'invalid-official-save',
          modelId: 'not-in-official-catalog',
          pricing: stalePrice,
          pricingSource: 'official',
        }),
      ),
    ).rejects.toThrow('官方默认价格必须匹配');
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
