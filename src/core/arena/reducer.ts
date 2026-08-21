import { calculateCost } from '@/core/pricing';
import type {
  ArenaState,
  EvaluationValue,
  ModelResultState,
  NormalizedModelEvent,
} from '@/core/arena/types';
import type { ArenaRunSnapshot } from '@/core/arena/types';

export type ArenaAction =
  | { type: 'run_initialized'; snapshot: ArenaRunSnapshot }
  | { type: 'provider_event'; event: NormalizedModelEvent }
  | { type: 'retry_queued'; modelConfigId: string }
  | { type: 'evaluation_changed'; modelConfigId: string; value: EvaluationValue }
  | { type: 'history_failed'; message: string }
  | { type: 'run_settled' }
  | { type: 'run_cleared' };

export const initialArenaState: ArenaState = {
  runId: null,
  order: [],
  results: {},
  running: false,
  historyError: null,
};

const terminalStatuses = new Set<ModelResultState['status']>([
  'succeeded',
  'failed',
  'timed_out',
  'cancelled',
]);

function createInitialResult(
  model: ArenaRunSnapshot['models'][number],
  ordinal: number,
): ModelResultState {
  return {
    model,
    ordinal,
    attempt: 1,
    status: 'queued',
    text: '',
    ttftMs: null,
    totalMs: null,
    usage: { inputTokens: null, outputTokens: null },
    cost: null,
    finishReason: null,
    error: null,
    evaluation: null,
  };
}

function updateFromProviderEvent(
  result: ModelResultState,
  event: NormalizedModelEvent,
): ModelResultState {
  if (terminalStatuses.has(result.status)) {
    return result;
  }

  switch (event.type) {
    case 'model_started':
      return result.status === 'queued' ? { ...result, status: 'connecting' } : result;
    case 'model_text_delta': {
      if (result.status !== 'connecting' && result.status !== 'streaming') {
        return result;
      }
      if (event.text.length === 0) {
        return result;
      }
      return {
        ...result,
        status: 'streaming',
        text: result.text + event.text,
        ttftMs: result.ttftMs ?? event.atMs,
      };
    }
    case 'model_usage':
      return {
        ...result,
        usage: event.usage,
        cost: calculateCost(event.usage, result.model.pricing),
      };
    case 'model_completed':
      return {
        ...result,
        status: 'succeeded',
        totalMs: event.atMs,
        finishReason: event.finishReason,
        cost: calculateCost(result.usage, result.model.pricing),
      };
    case 'model_failed':
      return {
        ...result,
        status: 'failed',
        totalMs: event.atMs,
        error: event.error,
      };
    case 'model_timed_out':
      return { ...result, status: 'timed_out', totalMs: event.atMs };
    case 'model_cancelled':
      return { ...result, status: 'cancelled', totalMs: event.atMs };
  }
}

export function arenaReducer(state: ArenaState, action: ArenaAction): ArenaState {
  switch (action.type) {
    case 'run_initialized': {
      const order = action.snapshot.models.map((model) => model.id);
      const results = Object.fromEntries(
        action.snapshot.models.map((model, ordinal) => [model.id, createInitialResult(model, ordinal)]),
      );
      return {
        runId: action.snapshot.runId,
        order,
        results,
        running: true,
        historyError: null,
      };
    }
    case 'provider_event': {
      const current = state.results[action.event.modelConfigId];
      if (!current) {
        return state;
      }
      return {
        ...state,
        results: {
          ...state.results,
          [action.event.modelConfigId]: updateFromProviderEvent(current, action.event),
        },
      };
    }
    case 'retry_queued': {
      const current = state.results[action.modelConfigId];
      if (!current || !terminalStatuses.has(current.status)) {
        return state;
      }
      return {
        ...state,
        running: true,
        results: {
          ...state.results,
          [action.modelConfigId]: {
            ...createInitialResult(current.model, current.ordinal),
            attempt: current.attempt + 1,
            evaluation: current.evaluation,
          },
        },
      };
    }
    case 'evaluation_changed': {
      const current = state.results[action.modelConfigId];
      if (!current) {
        return state;
      }
      return {
        ...state,
        results: {
          ...state.results,
          [action.modelConfigId]: { ...current, evaluation: action.value },
        },
      };
    }
    case 'history_failed':
      return { ...state, historyError: action.message };
    case 'run_settled':
      return { ...state, running: false };
    case 'run_cleared':
      return initialArenaState;
  }
}
