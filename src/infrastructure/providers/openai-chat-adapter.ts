import { z } from 'zod';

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

const chatChunkSchema = z.object({
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullable().optional(),
          })
          .passthrough()
          .optional(),
        finish_reason: z.string().nullable().optional(),
      }).passthrough(),
    )
    .optional(),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().nullable().optional(),
      completion_tokens: z.number().int().nonnegative().nullable().optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
}).passthrough();

const providerErrorBodySchema = z.object({
  error: z
    .object({
      message: z.string().optional(),
    })
    .passthrough()
    .optional(),
  message: z.string().optional(),
  base_resp: z
    .object({
      status_msg: z.string().optional(),
    })
    .passthrough()
    .optional(),
}).passthrough();

interface ChatStreamState {
  sawPayload: boolean;
  sawDone: boolean;
  finishReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  emittedText: string;
}

class ProviderHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ProviderHttpError';
    this.status = status;
  }
}

class ProviderProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderProtocolError';
  }
}

export function resolveChatCompletionsUrl(baseUrl: string): string {
  const endpoint = new URL(baseUrl);
  const path = endpoint.pathname.replace(/\/+$/, '');
  if (!path.endsWith('/chat/completions')) {
    endpoint.pathname = `${path}/chat/completions`;
  }
  return endpoint.toString();
}

async function readProviderError(response: Response): Promise<string> {
  const fallback = `模型服务返回 HTTP ${response.status}`;
  let text: string;
  try {
    text = (await response.text()).slice(0, 2_000);
  } catch {
    return fallback;
  }
  if (text.length === 0) return fallback;
  try {
    const parsed = providerErrorBodySchema.safeParse(JSON.parse(text));
    if (!parsed.success) return fallback;
    return (
      parsed.data.error?.message ??
      parsed.data.message ??
      parsed.data.base_resp?.status_msg ??
      fallback
    );
  } catch {
    return fallback;
  }
}

function readSseData(frame: string): string | null {
  const dataLines = frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart());
  return dataLines.length > 0 ? dataLines.join('\n') : null;
}

function takeSseFrames(buffer: string): { frames: string[]; remainder: string } {
  const frames: string[] = [];
  let remainder = buffer;
  let boundary = /\r?\n\r?\n/.exec(remainder);
  while (boundary?.index !== undefined) {
    frames.push(remainder.slice(0, boundary.index));
    remainder = remainder.slice(boundary.index + boundary[0].length);
    boundary = /\r?\n\r?\n/.exec(remainder);
  }
  return { frames, remainder };
}

function normalizeTextDelta(config: ModelConfig, incoming: string, emittedText: string): string {
  if (config.provider === 'minimax' && incoming.startsWith(emittedText)) {
    return incoming.slice(emittedText.length);
  }
  return incoming;
}

function parseChatFrame(
  frame: string,
  state: ChatStreamState,
  input: ProviderRunInput,
): NormalizedModelEvent[] {
  const data = readSseData(frame);
  if (data === null) return [];
  if (data === '[DONE]') {
    state.sawDone = true;
    return [];
  }

  let payload: unknown;
  try {
    payload = JSON.parse(data);
  } catch {
    throw new ProviderProtocolError('Chat Completions 流包含无效 JSON');
  }
  const parsed = chatChunkSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ProviderProtocolError('Chat Completions 流结构不兼容');
  }
  state.sawPayload = true;
  if (parsed.data.usage) {
    state.inputTokens = parsed.data.usage.prompt_tokens ?? state.inputTokens;
    state.outputTokens = parsed.data.usage.completion_tokens ?? state.outputTokens;
  }

  const events: NormalizedModelEvent[] = [];
  for (const choice of parsed.data.choices ?? []) {
    const content = choice.delta?.content;
    if (content) {
      const text = normalizeTextDelta(input.config, content, state.emittedText);
      if (text.length > 0) {
        state.emittedText += text;
        events.push({
          type: 'model_text_delta',
          modelConfigId: input.config.id,
          text,
          atMs: input.now() - input.startedAtMs,
        });
      }
    }
    if (choice.finish_reason) state.finishReason = choice.finish_reason;
  }
  return events;
}

export class OpenAIChatAdapter implements VisionProviderAdapter {
  async *stream(
    input: ProviderRunInput,
    signal: AbortSignal,
  ): AsyncIterable<NormalizedModelEvent> {
    const state: ChatStreamState = {
      sawPayload: false,
      sawDone: false,
      finishReason: null,
      inputTokens: null,
      outputTokens: null,
      emittedText: '',
    };

    try {
      const response = await fetch(resolveChatCompletionsUrl(input.config.baseUrl), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${input.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: input.config.modelId,
          stream: true,
          max_tokens: input.maxOutputTokens,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: input.prompt },
                { type: 'image_url', image_url: { url: input.image.dataUrl } },
              ],
            },
          ],
        }),
        redirect: 'error',
        signal,
      });
      if (!response.ok) {
        throw new ProviderHttpError(response.status, await readProviderError(response));
      }
      if (!response.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) {
        throw new ProviderProtocolError('Chat Completions 端点未返回 SSE 流');
      }
      if (!response.body) {
        throw new ProviderProtocolError('Chat Completions 端点返回了空响应体');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const extracted = takeSseFrames(buffer);
        buffer = extracted.remainder;
        for (const frame of extracted.frames) {
          for (const event of parseChatFrame(frame, state, input)) yield event;
        }
      }
      buffer += decoder.decode();
      if (buffer.trim().length > 0) {
        for (const event of parseChatFrame(buffer, state, input)) yield event;
      }

      if (
        !state.sawPayload ||
        (state.emittedText.length === 0 && state.finishReason === null) ||
        (!state.sawDone && state.finishReason === null)
      ) {
        throw new ProviderProtocolError('Chat Completions 流未返回完整终态');
      }
      const atMs = input.now() - input.startedAtMs;
      yield {
        type: 'model_usage',
        modelConfigId: input.config.id,
        usage: { inputTokens: state.inputTokens, outputTokens: state.outputTokens },
        atMs,
      };
      yield {
        type: 'model_completed',
        modelConfigId: input.config.id,
        finishReason: state.finishReason,
        atMs,
      };
    } catch (error) {
      yield {
        type: 'model_failed',
        modelConfigId: input.config.id,
        error: sanitizeProviderError(error, [
          input.config.apiKey,
          input.image.dataUrl,
          input.image.base64Payload,
        ]),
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
      if (event.type === 'model_failed') terminalError = event.error;
    }
    return {
      ok: false,
      status: toConnectionStatus(terminalError),
      error: terminalError,
    };
  }
}
