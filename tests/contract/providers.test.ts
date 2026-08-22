import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ImageRunSnapshot } from '@/core/arena/types';
import { AnthropicAdapter } from '@/infrastructure/providers/anthropic-adapter';
import { OpenAIAdapter } from '@/infrastructure/providers/openai-adapter';
import { createModelConfig } from '@/../tests/helpers';

const image: ImageRunSnapshot = {
  mediaType: 'image/png',
  dataUrl: 'data:image/png;base64,contract-image',
  base64Payload: 'contract-image',
  fingerprint: 'contract-fingerprint',
};

function sseResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream', 'x-request-id': 'request-test' },
  });
}

describe('provider SDK contracts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps an OpenAI Responses stream and sends the shared data URL', async () => {
    let requestBody = '';
    let authorization = '';
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      requestBody = typeof init?.body === 'string' ? init.body : '';
      authorization = new Headers(init?.headers).get('authorization') ?? '';
      return Promise.resolve(
        sseResponse(
          'data: {"type":"response.output_text.delta","delta":"OpenAI 文本"}\n\n' +
            'data: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":11,"output_tokens":7}}}\n\n' +
            'data: [DONE]\n\n',
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const config = createModelConfig();
    const events = [];
    for await (const event of new OpenAIAdapter().stream(
      {
        config,
        image,
        prompt: '共享提示词',
        maxOutputTokens: 100,
        startedAtMs: 0,
        now: () => 10,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(events.map((event) => event.type)).toEqual([
      'model_text_delta',
      'model_usage',
      'model_completed',
    ]);
    expect(requestBody).toContain(image.dataUrl);
    expect(requestBody).toContain('共享提示词');
    expect(authorization).toBe(`Bearer ${config.apiKey}`);
  });

  it('maps cumulative Anthropic usage and sends the shared Base64 payload', async () => {
    let requestBody = '';
    let apiKey = '';
    let directBrowserHeader = '';
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      requestBody = typeof init?.body === 'string' ? init.body : '';
      apiKey = new Headers(init?.headers).get('x-api-key') ?? '';
      directBrowserHeader =
        new Headers(init?.headers).get('anthropic-dangerous-direct-browser-access') ?? '';
      return Promise.resolve(
        sseResponse(
          'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":0}}}\n\n' +
            'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Claude 文本"}}\n\n' +
            'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":9}}\n\n' +
            'event: message_stop\ndata: {"type":"message_stop"}\n\n',
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const config = createModelConfig({
      id: 'anthropic',
      provider: 'anthropic',
      baseUrl: 'https://api.anthropic.test',
      origin: 'https://api.anthropic.test',
    });
    const events = [];
    for await (const event of new AnthropicAdapter().stream(
      {
        config,
        image,
        prompt: '共享提示词',
        maxOutputTokens: 100,
        startedAtMs: 0,
        now: () => 10,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(events.map((event) => event.type)).toEqual([
      'model_text_delta',
      'model_usage',
      'model_completed',
    ]);
    expect(events.find((event) => event.type === 'model_usage')).toMatchObject({
      usage: { inputTokens: 12, outputTokens: 9 },
    });
    expect(requestBody).toContain(image.base64Payload);
    expect(requestBody).toContain('共享提示词');
    expect(apiKey).toBe(config.apiKey);
    expect(directBrowserHeader).toBe('true');
  });

  it('preserves an OpenAI incomplete reason as a completed truncated result', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        sseResponse(
          'data: {"type":"response.output_text.delta","delta":"部分 JSON"}\n\n' +
            'data: {"type":"response.incomplete","response":{"status":"incomplete","incomplete_details":{"reason":"max_output_tokens"},"usage":{"input_tokens":11,"output_tokens":100}}}\n\n' +
            'data: [DONE]\n\n',
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const events = [];
    for await (const event of new OpenAIAdapter().stream(
      {
        config: createModelConfig(),
        image,
        prompt: '共享提示词',
        maxOutputTokens: 2048,
        startedAtMs: 0,
        now: () => 10,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(events.at(-1)).toMatchObject({
      type: 'model_completed',
      finishReason: 'max_output_tokens',
    });
  });
});
