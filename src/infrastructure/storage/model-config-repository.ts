import {
  createDefaultModelConfigs,
  modelConfigSchema,
  type ConnectionStatus,
  type ModelConfig,
} from '@/core/model-config';
import { normalizeEndpoint } from '@/infrastructure/security/endpoints';
import {
  openArenaDatabase,
  requestToPromise,
  storeNames,
  transactionToPromise,
} from '@/infrastructure/storage/database';

export class ModelConfigRepository {
  constructor(private readonly database: Promise<IDBDatabase> = openArenaDatabase()) {}

  async list(): Promise<ModelConfig[]> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readonly');
    const records = await requestToPromise(
      transaction.objectStore(storeNames.modelConfigs).getAll(),
    );
    return records
      .map((record) => modelConfigSchema.parse(record))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  async get(id: string): Promise<ModelConfig | null> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readonly');
    const record: unknown = await requestToPromise<unknown>(
      transaction.objectStore(storeNames.modelConfigs).get(id),
    );
    return record === undefined ? null : modelConfigSchema.parse(record);
  }

  async ensureDefaults(): Promise<ModelConfig[]> {
    const existing = await this.list();
    if (existing.length > 0) {
      return existing;
    }
    const defaults = createDefaultModelConfigs();
    const db = await this.database;
    const transaction = db.transaction(storeNames.modelConfigs, 'readwrite');
    for (const config of defaults) {
      transaction.objectStore(storeNames.modelConfigs).put(config);
    }
    await transactionToPromise(transaction);
    return defaults;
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
    const saved = modelConfigSchema.parse({
      ...input,
      baseUrl: endpoint.baseUrl,
      origin: endpoint.origin,
      apiKey,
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
