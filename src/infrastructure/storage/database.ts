export const DATABASE_NAME = 'vision-model-arena';
export const DATABASE_VERSION = 1;

export const storeNames = {
  modelConfigs: 'modelConfigs',
  runs: 'runs',
  results: 'results',
  evaluations: 'evaluations',
} as const;

function toDatabaseError(error: DOMException | null, fallback: string): Error {
  return error ?? new Error(fallback);
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result), { once: true });
    request.addEventListener(
      'error',
      () => reject(toDatabaseError(request.error, 'IndexedDB 请求失败')),
      { once: true },
    );
  });
}

export function transactionToPromise(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve(), { once: true });
    transaction.addEventListener(
      'abort',
      () => reject(toDatabaseError(transaction.error, 'IndexedDB 事务已中止')),
      { once: true },
    );
    transaction.addEventListener(
      'error',
      () => reject(toDatabaseError(transaction.error, 'IndexedDB 事务失败')),
      { once: true },
    );
  });
}

export function openArenaDatabase(databaseName = DATABASE_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, DATABASE_VERSION);
    request.addEventListener(
      'error',
      () => reject(toDatabaseError(request.error, '无法打开 IndexedDB')),
      { once: true },
    );
    request.addEventListener(
      'upgradeneeded',
      () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(storeNames.modelConfigs)) {
          const configs = database.createObjectStore(storeNames.modelConfigs, { keyPath: 'id' });
          configs.createIndex('provider', 'provider');
          configs.createIndex('enabled', 'enabled');
          configs.createIndex('updatedAt', 'updatedAt');
        }
        if (!database.objectStoreNames.contains(storeNames.runs)) {
          const runs = database.createObjectStore(storeNames.runs, { keyPath: 'id' });
          runs.createIndex('createdAt', 'createdAt');
          runs.createIndex('status', 'status');
        }
        if (!database.objectStoreNames.contains(storeNames.results)) {
          const results = database.createObjectStore(storeNames.results, { keyPath: 'id' });
          results.createIndex('runId', 'runId');
          results.createIndex('runIdOrdinal', ['runId', 'ordinal'], { unique: true });
        }
        if (!database.objectStoreNames.contains(storeNames.evaluations)) {
          const evaluations = database.createObjectStore(storeNames.evaluations, {
            keyPath: 'resultId',
          });
          evaluations.createIndex('runId', 'runId');
          evaluations.createIndex('updatedAt', 'updatedAt');
        }
      },
      { once: true },
    );
    request.addEventListener('success', () => resolve(request.result), { once: true });
  });
}

export async function clearAllLocalData(database: Promise<IDBDatabase>): Promise<void> {
  const db = await database;
  const transaction = db.transaction(Object.values(storeNames), 'readwrite');
  for (const storeName of Object.values(storeNames)) {
    transaction.objectStore(storeName).clear();
  }
  await transactionToPromise(transaction);
}
