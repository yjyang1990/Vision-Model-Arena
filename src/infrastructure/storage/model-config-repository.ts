import {
  createDefaultModelConfigs,
  modelConfigSchema,
  persistedModelConfigSchema,
  type ConnectionStatus,
  type ModelConfig,
  type PersistedModelConfig,
  type PricingConfig,
} from '@/core/model-config';
import { matchOfficialModelPrice } from '@/core/official-model-catalog';
import { normalizeEndpoint } from '@/infrastructure/security/endpoints';
import {
  openArenaDatabase,
  requestToPromise,
  storeNames,
  transactionToPromise,
} from '@/infrastructure/storage/database';

interface ReconciledModelConfig {
  config: ModelConfig;
  changed: boolean;
}

function pricingEquals(left: PricingConfig | null, right: PricingConfig | null): boolean {
  if (left === null || right === null) return left === right;
  return (
    left.inputPerMillion === right.inputPerMillion &&
    left.outputPerMillion === right.outputPerMillion &&
    left.currency === right.currency &&
    left.version === right.version
  );
}

function matchPersistedOfficialPrice(config: PersistedModelConfig): PricingConfig | null {
  try {
    const endpoint = normalizeEndpoint(config.baseUrl);
    return (
      matchOfficialModelPrice({
        provider: config.provider,
        baseUrl: endpoint.baseUrl,
        modelId: config.modelId,
      })?.pricing ?? null
    );
  } catch {
    return null;
  }
}

function hasPricingSource(record: unknown): boolean {
  return (
    typeof record === 'object' &&
    record !== null &&
    Object.prototype.hasOwnProperty.call(record, 'pricingSource')
  );
}

function reconcilePersistedModelConfig(record: unknown): ReconciledModelConfig {
  const persisted = persistedModelConfigSchema.parse(record);
  const officialPricing = matchPersistedOfficialPrice(persisted);
  const legacySource = !hasPricingSource(record) || persisted.pricingSource === undefined;

  if (legacySource) {
    const pricing = persisted.pricing ?? officialPricing;
    return {
      config: modelConfigSchema.parse({
        ...persisted,
        pricing,
        pricingSource:
          persisted.pricing !== null ? 'custom' : officialPricing === null ? null : 'official',
      }),
      changed: true,
    };
  }

  if (persisted.pricingSource === 'official') {
    return {
      config: modelConfigSchema.parse({
        ...persisted,
        pricing: officialPricing,
        pricingSource: officialPricing === null ? null : 'official',
      }),
      changed:
        officialPricing === null || !pricingEquals(persisted.pricing, officialPricing),
    };
  }

  return {
    config: modelConfigSchema.parse(persisted),
    changed: false,
  };
}

function sortByCreatedAt(configs: ModelConfig[]): ModelConfig[] {
  const providerOrder: Record<ModelConfig['provider'], number> = {
    openai: 0,
    anthropic: 1,
    qwen: 2,
    minimax: 3,
    zhipu: 4,
    doubao: 5,
    kimi: 6,
    deepseek: 7,
    'openai-chat': 8,
  };
  return configs.sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      providerOrder[left.provider] - providerOrder[right.provider] ||
      left.id.localeCompare(right.id),
  );
}

export class ModelConfigRepository {
  constructor(private readonly database: Promise<IDBDatabase> = openArenaDatabase()) {}

  async list(): Promise<ModelConfig[]> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readonly');
    const records = await requestToPromise<unknown[]>(
      transaction.objectStore(storeNames.modelConfigs).getAll(),
    );
    return sortByCreatedAt(records.map((record) => reconcilePersistedModelConfig(record).config));
  }

  async get(id: string): Promise<ModelConfig | null> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readonly');
    const record: unknown = await requestToPromise<unknown>(
      transaction.objectStore(storeNames.modelConfigs).get(id),
    );
    return record === undefined ? null : reconcilePersistedModelConfig(record).config;
  }

  async ensureDefaults(): Promise<ModelConfig[]> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readwrite');
    const store = transaction.objectStore(storeNames.modelConfigs);
    const records = await requestToPromise<unknown[]>(store.getAll());
    if (records.length === 0) {
      const defaults = createDefaultModelConfigs();
      for (const config of defaults) store.put(config);
      await transactionToPromise(transaction);
      return sortByCreatedAt(defaults);
    }

    const reconciled = records.map(reconcilePersistedModelConfig);
    for (const result of reconciled) {
      if (result.changed) store.put(result.config);
    }
    await transactionToPromise(transaction);
    return sortByCreatedAt(reconciled.map((result) => result.config));
  }

  async save(input: ModelConfig): Promise<ModelConfig> {
    const endpoint = normalizeEndpoint(input.baseUrl);
    const existing = await this.get(input.id);
    const originChanged = existing !== null && existing.origin !== endpoint.origin;
    const pathChanged = existing !== null && existing.baseUrl !== endpoint.baseUrl;
    const apiKey = originChanged && input.apiKey === existing.apiKey ? '' : input.apiKey;
    const connectionContractChanged =
      existing === null ||
      originChanged ||
      pathChanged ||
      existing.provider !== input.provider ||
      existing.modelId !== input.modelId ||
      existing.apiKey !== apiKey;
    const normalizedInput = modelConfigSchema.parse({
      ...input,
      baseUrl: endpoint.baseUrl,
      origin: endpoint.origin,
    });
    const officialPrice =
      normalizedInput.pricingSource === 'official'
        ? matchOfficialModelPrice({
            provider: normalizedInput.provider,
            baseUrl: endpoint.baseUrl,
            modelId: normalizedInput.modelId,
          })
        : null;
    if (normalizedInput.pricingSource === 'official' && officialPrice === null) {
      throw new Error('官方默认价格必须匹配当前服务商、Base URL 和模型 ID');
    }

    const saved = modelConfigSchema.parse({
      ...normalizedInput,
      apiKey,
      pricing:
        normalizedInput.pricingSource === 'official'
          ? officialPrice?.pricing
          : normalizedInput.pricing,
      lastConnectionStatus: connectionContractChanged ? null : input.lastConnectionStatus,
      lastTestedAt: connectionContractChanged ? null : input.lastTestedAt,
      createdAt: existing?.createdAt ?? input.createdAt,
      updatedAt: new Date().toISOString(),
    });
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readwrite');
    transaction.objectStore(storeNames.modelConfigs).put(saved);
    await transactionToPromise(transaction);
    return saved;
  }

  async updateConnectionStatus(
    id: string,
    status: ConnectionStatus,
    testedAt = new Date().toISOString(),
  ): Promise<ModelConfig> {
    const existing = await this.get(id);
    if (!existing) {
      throw new Error('找不到要更新的模型配置');
    }
    return this.save({
      ...existing,
      lastConnectionStatus: status,
      lastTestedAt: testedAt,
    });
  }

  async delete(id: string): Promise<void> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readwrite');
    transaction.objectStore(storeNames.modelConfigs).delete(id);
    await transactionToPromise(transaction);
  }
}
