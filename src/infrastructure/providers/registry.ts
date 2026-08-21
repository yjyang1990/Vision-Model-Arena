import type { ProviderKind } from '@/core/model-config';
import { AnthropicAdapter } from '@/infrastructure/providers/anthropic-adapter';
import type { VisionProviderAdapter } from '@/infrastructure/providers/contracts';
import { OpenAIAdapter } from '@/infrastructure/providers/openai-adapter';

export type ProviderAdapterRegistry = Record<ProviderKind, VisionProviderAdapter>;

export function createProviderAdapterRegistry(): ProviderAdapterRegistry {
  return {
    openai: new OpenAIAdapter(),
    anthropic: new AnthropicAdapter(),
  };
}
