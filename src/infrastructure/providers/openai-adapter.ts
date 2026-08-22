import type { NormalizedModelEvent, SafeProviderError } from '@/core/arena/types';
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
import type { ModelConfig } from '@/core/model-config';

export class OpenAIAdapter implements VisionProviderAdapter {
  async *stream(
    input: ProviderRunInput,
    signal: AbortSignal,
  ): AsyncIterable<NormalizedModelEvent> {
    try {
      const { default: OpenAI } = await import('openai');
      const client = new OpenAI({
        apiKey: input.config.apiKey,
        baseURL: input.config.baseUrl,
        dangerouslyAllowBrowser: true,
        maxRetries: 0,
      });
      const stream = await client.responses.create(
        {
          model: input.config.modelId,
          stream: true,
          max_output_tokens: input.maxOutputTokens,
          input: [
            {
              role: 'user',
              content: [
                { type: 'input_text', text: input.prompt },
                { type: 'input_image', image_url: input.image.dataUrl, detail: 'auto' },
              ],
            },
          ],
        },
        { signal },
      );

      for await (const event of stream) {
        const atMs = input.now() - input.startedAtMs;
        if (event.type === 'response.output_text.delta') {
          yield {
            type: 'model_text_delta',
            modelConfigId: input.config.id,
            text: event.delta,
            atMs,
          };
        } else if (event.type === 'response.completed' || event.type === 'response.incomplete') {
          yield {
            type: 'model_usage',
            modelConfigId: input.config.id,
            usage: {
              inputTokens: event.response.usage?.input_tokens ?? null,
              outputTokens: event.response.usage?.output_tokens ?? null,
            },
            atMs,
          };
          yield {
            type: 'model_completed',
            modelConfigId: input.config.id,
            finishReason:
              event.type === 'response.incomplete'
                ? event.response.incomplete_details?.reason ?? 'incomplete'
                : event.response.status ?? null,
            atMs,
          };
        } else if (event.type === 'response.failed' || event.type === 'error') {
          throw new Error('OpenAI Responses 流返回失败终态');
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
