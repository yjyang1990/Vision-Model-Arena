import type { ProviderKind } from '@/core/model-config';
import { providerPresets, type ProviderProtocol } from '@/core/provider-presets';
import { AnthropicAdapter } from '@/infrastructure/providers/anthropic-adapter';
import type { VisionProviderAdapter } from '@/infrastructure/providers/contracts';
import { OpenAIChatAdapter } from '@/infrastructure/providers/openai-chat-adapter';
import { OpenAIAdapter } from '@/infrastructure/providers/openai-adapter';

export type ProviderAdapterRegistry = Record<ProviderKind, VisionProviderAdapter>;

export function createProviderAdapterRegistry(): ProviderAdapterRegistry {
  const openAIChatAdapter = new OpenAIChatAdapter();
  const adaptersByProtocol: Record<ProviderProtocol, VisionProviderAdapter> = {
    'openai-responses': new OpenAIAdapter(),
    'anthropic-messages': new AnthropicAdapter(),
    'openai-chat': openAIChatAdapter,
  };
  return {
    openai: adaptersByProtocol[providerPresets.openai.protocol],
    anthropic: adaptersByProtocol[providerPresets.anthropic.protocol],
    qwen: adaptersByProtocol[providerPresets.qwen.protocol],
    minimax: adaptersByProtocol[providerPresets.minimax.protocol],
    zhipu: adaptersByProtocol[providerPresets.zhipu.protocol],
    doubao: adaptersByProtocol[providerPresets.doubao.protocol],
    kimi: adaptersByProtocol[providerPresets.kimi.protocol],
    deepseek: adaptersByProtocol[providerPresets.deepseek.protocol],
    'openai-chat': adaptersByProtocol[providerPresets['openai-chat'].protocol],
  };
}
