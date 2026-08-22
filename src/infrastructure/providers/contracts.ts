import type { ModelConfig } from '@/core/model-config';
import type {
  ImageRunSnapshot,
  NormalizedModelEvent,
  SafeProviderError,
} from '@/core/arena/types';

export interface ProviderRunInput {
  config: ModelConfig;
  image: ImageRunSnapshot;
  prompt: string;
  maxOutputTokens: number;
  startedAtMs: number;
  now: () => number;
}

export interface ConnectionTestResult {
  ok: boolean;
  status: ModelConfig['lastConnectionStatus'];
  error: SafeProviderError | null;
}

export interface VisionProviderAdapter {
  stream(input: ProviderRunInput, signal: AbortSignal): AsyncIterable<NormalizedModelEvent>;
  testConnection(config: ModelConfig, signal: AbortSignal): Promise<ConnectionTestResult>;
}
