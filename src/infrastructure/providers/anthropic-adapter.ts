import type { NormalizedModelEvent, SafeProviderError } from '@/core/arena/types';
import type { ModelConfig } from '@/core/model-config';
import type {
  ConnectionTestResult,
  ProviderRunInput,
  VisionProviderAdapter,
} from '@/infrastructure/providers/contracts';
import {
  sanitizeProviderError,
  toConnectionStatus,
} from '@/infrastructure/providers/errors';
import {
  connectionTestImage,
  connectionTestPrompt,
} from '@/infrastructure/providers/test-image';

export class AnthropicAdapter implements VisionProviderAdapter {
  async *stream(
    input: ProviderRunInput,
    signal: AbortSignal,
  ): AsyncIterable<NormalizedModelEvent> {
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    let finishReason: string | null = null;

    try {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({
        apiKey: input.config.apiKey,
        baseURL: input.config.baseUrl,
        dangerouslyAllowBrowser: true,
        maxRetries: 0,
      });
      const stream = await client.messages.create(
        {
          model: input.config.modelId,
          stream: true,
          max_tokens: input.maxOutputTokens,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: input.image.mediaType,
                    data: input.image.base64Payload,
                  },
                },
                { type: 'text', text: input.prompt },
              ],
            },
          ],
        },
        { signal },
      );

      for await (const event of stream) {
        const atMs = input.now() - input.startedAtMs;
        if (event.type === 'message_start') {
          inputTokens = event.message.usage.input_tokens;
          outputTokens = event.message.usage.output_tokens;
        } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield {
            type: 'model_text_delta',
            modelConfigId: input.config.id,
            text: event.delta.text,
            atMs,
          };
        } else if (event.type === 'message_delta') {
          outputTokens = event.usage.output_tokens;
          finishReason = event.delta.stop_reason;
        } else if (event.type === 'message_stop') {
          yield {
            type: 'model_usage',
            modelConfigId: input.config.id,
            usage: { inputTokens, outputTokens },
            atMs,
          };
          yield {
            type: 'model_completed',
            modelConfigId: input.config.id,
            finishReason,
            atMs,
          };
        }
      }
    } catch (error) {
      yield {
        type: 'model_failed',
        modelConfigId: input.config.id,
        error: sanitizeProviderError(error, [input.config.apiKey]),
        atMs: input.now() - input.startedAtMs,
      };
    }
  }

  async testConnection(config: ModelConfig, signal: AbortSignal): Promise<ConnectionTestResult> {
    const startedAtMs = performance.now();
    let terminalError: SafeProviderError | null = null;
    for await (const event of this.stream(
      {
        config,
        image: connectionTestImage,
        prompt: connectionTestPrompt,
        maxOutputTokens: 16,
        startedAtMs,
        now: () => performance.now(),
      },
      signal,
    )) {
      if (event.type === 'model_completed') {
        return { ok: true, status: 'connected', error: null };
      }
      if (event.type === 'model_failed') {
        terminalError = event.error;
      }
    }
    return {
      ok: false,
      status: toConnectionStatus(terminalError),
      error: terminalError,
    };
  }
}
