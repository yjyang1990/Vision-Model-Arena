import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ImageRunSnapshot } from '@/core/arena/types';
import { AnthropicAdapter } from '@/infrastructure/providers/anthropic-adapter';
import {
  OpenAIChatAdapter,
  resolveChatCompletionsUrl,
} from '@/infrastructure/providers/openai-chat-adapter';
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

function chunkedSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8' } },
  );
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

  it('streams a native Chat Completions response with only standard request headers', async () => {
    let requestUrl = '';
    let requestBody = '';
    let requestHeaders = new Headers();
    let redirect: RequestRedirect | undefined;
    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      requestUrl =
        input instanceof Request ? input.url : input instanceof URL ? input.href : input;
      requestBody = typeof init?.body === 'string' ? init.body : '';
      requestHeaders = new Headers(init?.headers);
      redirect = init?.redirect;
      return Promise.resolve(
        chunkedSseResponse([
          'data: {"choices":[{"delta":{"content":"你',
          '好"},"finish_reason":null}]}\r\n\r\n',
          'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":13,"completion_tokens":4}}\n\n',
          'data: [DONE]\n\n',
        ]),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const config = createModelConfig({
      provider: 'qwen',
      baseUrl: 'https://dashscope.example/compatible-mode/v1',
      origin: 'https://dashscope.example',
      modelId: 'qwen3-vl-plus',
    });
    const events = [];
    for await (const event of new OpenAIChatAdapter().stream(
      {
        config,
        image,
        prompt: '共享提示词',
        maxOutputTokens: 4096,
        startedAtMs: 0,
        now: () => 12,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(requestUrl).toBe('https://dashscope.example/compatible-mode/v1/chat/completions');
    expect(requestHeaders.get('authorization')).toBe(`Bearer ${config.apiKey}`);
    expect(requestHeaders.get('content-type')).toBe('application/json');
    expect([...requestHeaders.keys()].sort()).toEqual(['authorization', 'content-type']);
    expect(requestHeaders.get('x-stainless-lang')).toBeNull();
    expect(requestBody).toContain(image.dataUrl);
    expect(requestBody).toContain('共享提示词');
    expect(requestBody).toContain('"max_tokens":4096');
    expect(redirect).toBe('error');
    expect(events).toMatchObject([
      { type: 'model_text_delta', text: '你好' },
      { type: 'model_usage', usage: { inputTokens: 13, outputTokens: 4 } },
      { type: 'model_completed', finishReason: 'stop' },
    ]);
  });

  it('ignores DeepSeek SSE keep-alive comments while streaming vision output', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        sseResponse(
          ': keep-alive\n\n' +
            'data: {"choices":[{"delta":{"content":"图像内容"},"finish_reason":null}]}\n\n' +
            ': keep-alive\n\n' +
            'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":20,"completion_tokens":4}}\n\n' +
            'data: [DONE]\n\n',
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const config = createModelConfig({
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com',
      origin: 'https://api.deepseek.com',
      modelId: 'deepseek-v4-flash-vision-exp',
    });
    const events = [];
    for await (const event of new OpenAIChatAdapter().stream(
      {
        config,
        image,
        prompt: '理解图片',
        maxOutputTokens: 4096,
        startedAtMs: 0,
        now: () => 12,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.deepseek.com/chat/completions');
    expect(events).toMatchObject([
      { type: 'model_text_delta', text: '图像内容' },
      { type: 'model_usage', usage: { inputTokens: 20, outputTokens: 4 } },
      { type: 'model_completed', finishReason: 'stop' },
    ]);
  });

  it('deduplicates cumulative MiniMax chunks and accepts a complete endpoint URL', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        sseResponse(
          'data: {"choices":[{"delta":{"content":"前半"},"finish_reason":null}]}\n\n' +
            'data: {"choices":[{"delta":{"content":"前半后半"},"finish_reason":null}]}\n\n' +
            'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\n' +
            'data: [DONE]\n\n',
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const config = createModelConfig({
      provider: 'minimax',
      baseUrl: 'https://api.minimax.example/v1/chat/completions',
      origin: 'https://api.minimax.example',
    });
    const events = [];
    for await (const event of new OpenAIChatAdapter().stream(
      {
        config,
        image,
        prompt: '理解图片',
        maxOutputTokens: 100,
        startedAtMs: 0,
        now: () => 10,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.minimax.example/v1/chat/completions');
    expect(
      events.filter((event) => event.type === 'model_text_delta').map((event) => event.text),
    ).toEqual(['前半', '后半']);
    expect(events.at(-1)).toMatchObject({ type: 'model_completed', finishReason: 'length' });
  });

  it.each([
    {
      name: 'HTTP authentication error',
      response: () =>
        new Response(
          JSON.stringify({
            error: {
              message:
                'invalid test-secret-key-123456 data:image/png;base64,contract-image',
            },
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      code: 'invalid_key',
    },
    {
      name: 'non-SSE success response',
      response: () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
      code: 'provider_error',
    },
    {
      name: 'malformed SSE payload',
      response: () => sseResponse('data: {not-json}\n\n'),
      code: 'provider_error',
    },
    {
      name: 'stream without terminal event',
      response: () => sseResponse('data: {"choices":[{"delta":{"content":"部分"}}]}\n\n'),
      code: 'provider_error',
    },
  ])('fails safely for $name', async ({ response, code }) => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => Promise.resolve(response())));
    const config = createModelConfig({ provider: 'zhipu' });
    const events = [];
    for await (const event of new OpenAIChatAdapter().stream(
      {
        config,
        image,
        prompt: '测试错误',
        maxOutputTokens: 100,
        startedAtMs: 0,
        now: () => 10,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    const failure = events.at(-1);
    expect(failure).toMatchObject({ type: 'model_failed', error: { code } });
    if (failure?.type === 'model_failed') {
      expect(failure.error.message).not.toContain(config.apiKey);
      expect(failure.error.message).not.toContain(image.dataUrl);
      expect(failure.error.message).not.toContain(image.base64Payload);
    }
  });

  it('rejects a DONE stream that contains usage but no answer or finish reason', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() =>
        Promise.resolve(
          sseResponse(
            'data: {"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":0}}\n\n' +
              'data: [DONE]\n\n',
          ),
        ),
      ),
    );
    const events = [];
    for await (const event of new OpenAIChatAdapter().stream(
      {
        config: createModelConfig({ provider: 'kimi' }),
        image,
        prompt: '空流测试',
        maxOutputTokens: 100,
        startedAtMs: 0,
        now: () => 10,
      },
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(events.at(-1)).toMatchObject({
      type: 'model_failed',
      error: { code: 'provider_error' },
    });
  });

  it('preserves URL query parameters when resolving the Chat endpoint', () => {
    expect(resolveChatCompletionsUrl('https://example.test/v1?region=cn')).toBe(
      'https://example.test/v1/chat/completions?region=cn',
    );
  });
});
