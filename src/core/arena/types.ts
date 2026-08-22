import type { NonSecretModelSnapshot } from '@/core/model-config';
import type { CostSnapshot, TokenUsage } from '@/core/pricing';
import type { PromptPresetId } from '@/core/arena/presets';

export type SupportedImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp';

export const maxOutputTokenOptions = [2048, 4096, 8192] as const;
export type MaxOutputTokens = (typeof maxOutputTokenOptions)[number];
export const defaultMaxOutputTokens: MaxOutputTokens = 4096;

export interface ImageRunSnapshot {
  mediaType: SupportedImageMediaType;
  dataUrl: string;
  base64Payload: string;
  fingerprint: string;
}

export interface ArenaRunSnapshot {
  runId: string;
  image: ImageRunSnapshot;
  prompt: string;
  presetId: PromptPresetId;
  presetVersion: number;
  maxOutputTokens: MaxOutputTokens;
  models: NonSecretModelSnapshot[];
  startedAt: string;
}

export type ProviderErrorCode =
  | 'invalid_key'
  | 'cors_blocked'
  | 'cors_or_network'
  | 'protocol_mismatch'
  | 'model_unavailable'
  | 'rate_limited'
  | 'timeout'
  | 'cancelled'
  | 'provider_error';

export interface SafeProviderError {
  code: ProviderErrorCode;
  message: string;
  httpStatus: number | null;
  retryable: boolean;
}

export type ModelResultStatus =
  | 'idle'
  | 'queued'
  | 'connecting'
  | 'streaming'
  | 'succeeded'
  | 'failed'
  | 'timed_out'
  | 'cancelled';

export type EvaluationValue = 'accurate' | 'omission' | null;

export interface ModelResultState {
  model: NonSecretModelSnapshot;
  ordinal: number;
  attempt: number;
  status: ModelResultStatus;
  text: string;
  ttftMs: number | null;
  totalMs: number | null;
  usage: TokenUsage;
  cost: CostSnapshot | null;
  finishReason: string | null;
  error: SafeProviderError | null;
  evaluation: EvaluationValue;
}

export type NormalizedModelEvent =
  | { type: 'model_started'; modelConfigId: string; atMs: number }
  | { type: 'model_text_delta'; modelConfigId: string; text: string; atMs: number }
  | { type: 'model_usage'; modelConfigId: string; usage: TokenUsage; atMs: number }
  | {
      type: 'model_completed';
      modelConfigId: string;
      finishReason: string | null;
      atMs: number;
    }
  | {
      type: 'model_failed';
      modelConfigId: string;
      error: SafeProviderError;
      atMs: number;
    }
  | { type: 'model_timed_out'; modelConfigId: string; atMs: number }
  | { type: 'model_cancelled'; modelConfigId: string; atMs: number };

export interface ArenaState {
  runId: string | null;
  order: string[];
  results: Record<string, ModelResultState>;
  running: boolean;
  historyError: string | null;
}

const truncatedFinishReasons = new Set([
  'max_tokens',
  'max_output_tokens',
  'length',
]);

export function isOutputTruncated(finishReason: string | null): boolean {
  return finishReason !== null && truncatedFinishReasons.has(finishReason);
}
