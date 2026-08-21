import type { PromptPresetId } from '@/core/arena/presets';
import type {
  ArenaRunSnapshot,
  EvaluationValue,
  ModelResultState,
  ModelResultStatus,
  SafeProviderError,
} from '@/core/arena/types';
import type { NonSecretModelSnapshot } from '@/core/model-config';
import type { CostSnapshot, TokenUsage } from '@/core/pricing';
import {
  openArenaDatabase,
  requestToPromise,
  storeNames,
  transactionToPromise,
} from '@/infrastructure/storage/database';

export const HISTORY_LIMIT = 100;

export interface PersistedRun {
  id: string;
  createdAt: string;
  prompt: string;
  presetId: PromptPresetId;
  presetVersion: number;
  maxOutputTokens: number;
  imageFingerprint: string;
  imageRetained: false;
  modelCount: number;
  succeededCount: number;
  failedCount: number;
  status: 'completed';
}

export interface PersistedResult {
  id: string;
  runId: string;
  ordinal: number;
  model: NonSecretModelSnapshot;
  attempt: number;
  status: ModelResultStatus;
  text: string;
  ttftMs: number | null;
  totalMs: number | null;
  usage: TokenUsage;
  cost: CostSnapshot | null;
  finishReason: string | null;
  error: SafeProviderError | null;
}

export interface PersistedEvaluation {
  resultId: string;
  runId: string;
  value: EvaluationValue;
  updatedAt: string;
}

export interface HistoryDetail {
  run: PersistedRun;
  results: Array<PersistedResult & { evaluation: EvaluationValue }>;
}

function resultId(runId: string, modelConfigId: string): string {
  return `${runId}:${modelConfigId}`;
}

function runSortKey(run: PersistedRun): string {
  return `${run.createdAt}:${run.id}`;
}

function toPersistedRun(
  snapshot: ArenaRunSnapshot,
  results: Record<string, ModelResultState>,
): PersistedRun {
  const values = snapshot.models
    .map((model) => results[model.id])
    .filter((result): result is ModelResultState => result !== undefined);
  return {
    id: snapshot.runId,
    createdAt: snapshot.startedAt,
    prompt: snapshot.prompt,
    presetId: snapshot.presetId,
    presetVersion: snapshot.presetVersion,
    maxOutputTokens: snapshot.maxOutputTokens,
    imageFingerprint: snapshot.image.fingerprint,
    imageRetained: false,
    modelCount: values.length,
    succeededCount: values.filter((result) => result.status === 'succeeded').length,
    failedCount: values.filter((result) => result.status !== 'succeeded').length,
    status: 'completed',
  };
}

function toPersistedResult(snapshot: ArenaRunSnapshot, result: ModelResultState): PersistedResult {
  return {
    id: resultId(snapshot.runId, result.model.id),
    runId: snapshot.runId,
    ordinal: result.ordinal,
    model: result.model,
    attempt: result.attempt,
    status: result.status,
    text: result.text,
    ttftMs: result.ttftMs,
    totalMs: result.totalMs,
    usage: result.usage,
    cost: result.cost,
    finishReason: result.finishReason,
    error: result.error,
  };
}

export class HistoryRepository {
  constructor(private readonly database: Promise<IDBDatabase> = openArenaDatabase()) {}

  async saveRun(
    snapshot: ArenaRunSnapshot,
    results: Record<string, ModelResultState>,
  ): Promise<void> {
    const db = await this.database;
    const transaction = db.transaction(
      [storeNames.runs, storeNames.results, storeNames.evaluations],
      'readwrite',
    );
    const runStore = transaction.objectStore(storeNames.runs);
    const resultStore = transaction.objectStore(storeNames.results);
    const evaluationStore = transaction.objectStore(storeNames.evaluations);
    const run = toPersistedRun(snapshot, results);
    runStore.put(run);

    for (const model of snapshot.models) {
      const result = results[model.id];
      if (!result) continue;
      const persistedResult = toPersistedResult(snapshot, result);
      resultStore.put(persistedResult);
      if (result.evaluation !== null) {
        evaluationStore.put({
          resultId: persistedResult.id,
          runId: snapshot.runId,
          value: result.evaluation,
          updatedAt: new Date().toISOString(),
        } satisfies PersistedEvaluation);
      }
    }

    const allRuns = (await requestToPromise(runStore.getAll())) as PersistedRun[];
    const runsToDelete = allRuns
      .sort((left, right) => runSortKey(right).localeCompare(runSortKey(left)))
      .slice(HISTORY_LIMIT);
    for (const oldRun of runsToDelete) {
      runStore.delete(oldRun.id);
      const resultKeys = await requestToPromise(resultStore.index('runId').getAllKeys(oldRun.id));
      const evaluationKeys = await requestToPromise(
        evaluationStore.index('runId').getAllKeys(oldRun.id),
      );
      for (const key of resultKeys) resultStore.delete(key);
      for (const key of evaluationKeys) evaluationStore.delete(key);
    }
    await transactionToPromise(transaction);
  }

  async prune(): Promise<void> {
    const runs = await this.listRuns();
    if (runs.length <= HISTORY_LIMIT) return;
    await this.deleteRuns(runs.slice(HISTORY_LIMIT).map((run) => run.id));
  }

  async listRuns(): Promise<PersistedRun[]> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.runs, 'readonly');
    const records = (await requestToPromise(
      transaction.objectStore(storeNames.runs).getAll(),
    )) as PersistedRun[];
    return records.sort((left, right) => runSortKey(right).localeCompare(runSortKey(left)));
  }

  async getRun(id: string): Promise<HistoryDetail | null> {
    const db = await this.database;
    const transaction = db.transaction(
      [storeNames.runs, storeNames.results, storeNames.evaluations],
      'readonly',
    );
    const run = (await requestToPromise(
      transaction.objectStore(storeNames.runs).get(id),
    )) as PersistedRun | undefined;
    if (!run) return null;
    const results = (await requestToPromise(
      transaction.objectStore(storeNames.results).index('runId').getAll(id),
    )) as PersistedResult[];
    const evaluations = (await requestToPromise(
      transaction.objectStore(storeNames.evaluations).index('runId').getAll(id),
    )) as PersistedEvaluation[];
    const evaluationMap = new Map(
      evaluations.map((evaluation) => [evaluation.resultId, evaluation.value]),
    );
    return {
      run,
      results: results
        .sort((left, right) => left.ordinal - right.ordinal)
        .map((result) => ({ ...result, evaluation: evaluationMap.get(result.id) ?? null })),
    };
  }

  async updateEvaluation(
    runId: string,
    modelConfigId: string,
    value: EvaluationValue,
  ): Promise<void> {
    const db = await this.database;
    const transaction = db.transaction(storeNames.evaluations, 'readwrite');
    const store = transaction.objectStore(storeNames.evaluations);
    const id = resultId(runId, modelConfigId);
    if (value === null) {
      store.delete(id);
    } else {
      store.put({
        resultId: id,
        runId,
        value,
        updatedAt: new Date().toISOString(),
      } satisfies PersistedEvaluation);
    }
    await transactionToPromise(transaction);
  }

  async clearHistory(): Promise<void> {
    const db = await this.database;
    const transaction = db.transaction(
      [storeNames.runs, storeNames.results, storeNames.evaluations],
      'readwrite',
    );
    transaction.objectStore(storeNames.runs).clear();
    transaction.objectStore(storeNames.results).clear();
    transaction.objectStore(storeNames.evaluations).clear();
    await transactionToPromise(transaction);
  }

  async exportHistory(): Promise<string> {
    const runs = await this.listRuns();
    const details = await Promise.all(runs.map((run) => this.getRun(run.id)));
    return JSON.stringify(
      {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        runs: details.filter((detail): detail is HistoryDetail => detail !== null),
      },
      null,
      2,
    );
  }

  private async deleteRuns(ids: string[]): Promise<void> {
    const db = await this.database;
    const transaction = db.transaction(
      [storeNames.runs, storeNames.results, storeNames.evaluations],
      'readwrite',
    );
    const runStore = transaction.objectStore(storeNames.runs);
    const resultStore = transaction.objectStore(storeNames.results);
    const evaluationStore = transaction.objectStore(storeNames.evaluations);
    for (const id of ids) {
      runStore.delete(id);
      const resultKeys = await requestToPromise(resultStore.index('runId').getAllKeys(id));
      const evaluationKeys = await requestToPromise(
        evaluationStore.index('runId').getAllKeys(id),
      );
      for (const key of resultKeys) resultStore.delete(key);
      for (const key of evaluationKeys) evaluationStore.delete(key);
    }
    await transactionToPromise(transaction);
  }
}
