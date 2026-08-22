import { expect, test, type Page } from '@playwright/test';

import { validPngFile } from '../fixtures/valid-image';

const supportedViewports = [
  { width: 375, height: 812 },
  { width: 768, height: 900 },
  { width: 1024, height: 900 },
  { width: 1440, height: 900 },
  { width: 1536, height: 1024 },
];

function jsonContainsExactString(json: string, expected: string): boolean {
  function visit(value: unknown): boolean {
    if (value === expected) return true;
    if (Array.isArray(value)) return value.some(visit);
    if (value !== null && typeof value === 'object') {
      return Object.values(value).some(visit);
    }
    return false;
  }

  return visit(JSON.parse(json) as unknown);
}

async function seedConnectedConfigs(page: Page, includeThird = false): Promise<void> {
  await page.evaluate(async (withThird) => {
    const request = indexedDB.open('vision-model-arena', 1);
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('无法打开测试 IndexedDB'));
    });
    const transaction = database.transaction('modelConfigs', 'readwrite');
    const store = transaction.objectStore('modelConfigs');
    const now = new Date().toISOString();
    store.put({
      id: 'preset-openai',
      provider: 'openai',
      displayName: 'OpenAI Mock',
      baseUrl: 'https://mock-openai.example/v1',
      origin: 'https://mock-openai.example',
      apiKey: 'e2e-openai-secret-key',
      modelId: 'openai-vision-mock',
      supportsVision: true,
      enabled: true,
      lastConnectionStatus: 'connected',
      lastTestedAt: now,
      pricing: null,
      createdAt: '2026-08-21T00:00:00.000Z',
      updatedAt: now,
    });
    if (withThird) {
      store.put({
        id: 'third-openai',
        provider: 'openai',
        displayName: 'Third OpenAI Mock',
        baseUrl: 'https://mock-openai.example/v1',
        origin: 'https://mock-openai.example',
        apiKey: 'e2e-third-openai-secret-key',
        modelId: 'openai-vision-third',
        supportsVision: true,
        enabled: true,
        lastConnectionStatus: 'connected',
        lastTestedAt: now,
        pricing: null,
        createdAt: '2026-08-21T00:00:02.000Z',
        updatedAt: now,
      });
    }
    store.put({
      id: 'preset-anthropic',
      provider: 'anthropic',
      displayName: 'Anthropic Mock',
      baseUrl: 'https://mock-anthropic.example',
      origin: 'https://mock-anthropic.example',
      apiKey: 'e2e-anthropic-secret-key',
      modelId: 'anthropic-vision-mock',
      supportsVision: true,
      enabled: true,
      lastConnectionStatus: 'connected',
      lastTestedAt: now,
      pricing: null,
      createdAt: '2026-08-21T00:00:01.000Z',
      updatedAt: now,
    });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('无法写入测试模型配置'));
    });
    database.close();
  }, includeThird);
}

async function seedConnectedChatConfigs(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const request = indexedDB.open('vision-model-arena', 1);
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('无法打开测试 IndexedDB'));
    });
    const transaction = database.transaction('modelConfigs', 'readwrite');
    const store = transaction.objectStore('modelConfigs');
    const now = new Date().toISOString();
    for (const config of [
      {
        id: 'qwen-chat',
        provider: 'qwen',
        displayName: '通义千问 Mock',
        baseUrl: 'https://mock-qwen.example/compatible-mode/v1',
        origin: 'https://mock-qwen.example',
        apiKey: 'e2e-qwen-secret-key',
        modelId: 'qwen3-vl-plus',
        createdAt: '2026-08-21T00:00:00.000Z',
      },
      {
        id: 'minimax-chat',
        provider: 'minimax',
        displayName: 'MiniMax Mock',
        baseUrl: 'https://mock-minimax.example/v1',
        origin: 'https://mock-minimax.example',
        apiKey: 'e2e-minimax-secret-key',
        modelId: 'MiniMax-M3',
        createdAt: '2026-08-21T00:00:01.000Z',
      },
    ]) {
      store.put({
        ...config,
        supportsVision: true,
        enabled: true,
        lastConnectionStatus: 'connected',
        lastTestedAt: now,
        pricing: null,
        updatedAt: now,
      });
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('无法写入测试模型配置'));
    });
    database.close();
  });
}

test('runs two providers with one image and prompt, then restores text-only history', async ({ page }) => {
  const requests: Array<{ url: string; body: string }> = [];
  await page.route('https://mock-openai.example/**', async (route) => {
    requests.push({ url: route.request().url(), body: route.request().postData() ?? '' });
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'data: {"type":"response.output_text.delta","delta":"OpenAI 已识别图片"}\n\n' +
        'data: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":10,"output_tokens":5}}}\n\n' +
        'data: [DONE]\n\n',
    });
  });
  await page.route('https://mock-anthropic.example/**', async (route) => {
    requests.push({ url: route.request().url(), body: route.request().postData() ?? '' });
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":0}}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Anthropic 已识别图片"}}\n\n' +
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":7}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await seedConnectedConfigs(page);
  await page.reload();
  await page.getByLabel('待比较图片预览').count();
  await page.locator('input[type="file"]').setInputFiles(validPngFile);
  await expect(page.getByText('arena-fixture.png')).toBeVisible();
  const prompt = await page.getByLabel('统一识别指令').inputValue();
  await page.getByRole('button', { name: '开始识别' }).click();

  await expect(page.getByText('OpenAI 已识别图片')).toBeVisible();
  await expect(page.getByText('Anthropic 已识别图片')).toBeVisible();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests.every((request) => jsonContainsExactString(request.body, prompt))).toBe(true);
  const sharedBase64 = requests
    .find((request) => request.url.includes('mock-openai'))
    ?.body.match(/data:image\/png;base64,([^"]+)/)?.[1];
  expect(sharedBase64).toBeTruthy();
  expect(requests.find((request) => request.url.includes('mock-anthropic'))?.body).toContain(
    sharedBase64,
  );
  const headings = await page.locator('article h3').allTextContents();
  expect(headings).toEqual(['OpenAI Mock', 'Anthropic Mock']);

  await page.getByRole('link', { name: '历史记录' }).click();
  await expect(page.getByText('原图未保留').first()).toBeVisible();
  await page.locator('section a').first().click();
  await expect(page.getByText('OpenAI 已识别图片')).toBeVisible();
  await expect(page.getByText('原图未保留，刷新后不能重试')).toBeVisible();
});

test('runs two domestic official Chat providers with the same Base64 image and prompt', async ({
  page,
}) => {
  const requests: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
  await page.route('https://mock-qwen.example/**', async (route) => {
    requests.push({
      url: route.request().url(),
      body: route.request().postData() ?? '',
      headers: route.request().headers(),
    });
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'data: {"choices":[{"delta":{"content":"千问已识别图片"},"finish_reason":null}]}\n\n' +
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}\n\n' +
        'data: [DONE]\n\n',
    });
  });
  await page.route('https://mock-minimax.example/**', async (route) => {
    requests.push({
      url: route.request().url(),
      body: route.request().postData() ?? '',
      headers: route.request().headers(),
    });
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'data: {"choices":[{"delta":{"content":"MiniMax 已识别图片"},"finish_reason":null}]}\n\n' +
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n' +
        'data: [DONE]\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await seedConnectedChatConfigs(page);
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(validPngFile);
  const prompt = await page.getByLabel('统一识别指令').inputValue();
  await page.getByRole('button', { name: '开始识别' }).click();

  await expect(page.getByText('千问已识别图片')).toBeVisible();
  await expect(page.getByText('MiniMax 已识别图片')).toBeVisible();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests.every((request) => jsonContainsExactString(request.body, prompt))).toBe(true);
  expect(requests.every((request) => request.url.endsWith('/chat/completions'))).toBe(true);
  expect(requests.every((request) => request.headers['x-stainless-lang'] === undefined)).toBe(true);
  const imagePayloads = requests.map(
    (request) => request.body.match(/data:image\/png;base64,([^"}]+)/)?.[1],
  );
  expect(imagePayloads[0]).toBeTruthy();
  expect(imagePayloads[0]).toBe(imagePayloads[1]);
  expect(await page.locator('article h3').allTextContents()).toEqual([
    '通义千问 Mock',
    'MiniMax Mock',
  ]);
});

test('isolates a no-response provider failure from a successful sibling model', async ({ page }) => {
  await page.route('https://mock-openai.example/**', async (route) => {
    await route.abort('failed');
  });
  await page.route('https://mock-anthropic.example/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":0}}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"兄弟模型仍然完成"}}\n\n' +
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":7}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await seedConnectedConfigs(page);
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(validPngFile);
  await page.getByRole('button', { name: '开始识别' }).click();

  await expect(page.getByText('cors_or_network')).toBeVisible();
  await expect(page.getByText('兄弟模型仍然完成')).toBeVisible();
  await expect(page.getByText('1 / 2 个模型已完成')).toBeVisible();
});

test('does not allow a header-only invalid image to start a run', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await seedConnectedConfigs(page);
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
    ]),
  });

  await expect(page.getByText('图片无法解码，请选择有效图片').first()).toBeVisible();
  await expect(page.getByRole('button', { name: '开始识别' })).toBeDisabled();
});

test('renders three-model JSON results with local table controls and persisted settings', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: 'http://127.0.0.1:4173',
  });
  const requestBodies: string[] = [];
  await page.route('https://mock-openai.example/**', async (route) => {
    const body = route.request().postData() ?? '';
    requestBodies.push(body);
    const text = body.includes('openai-vision-third')
      ? '[{"item":"Third","very_long_column_name":"可横向滚动","score":88}]'
      : '[{"item":"First","very_long_column_name":"完整表格内容","score":99}]';
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        `data: ${JSON.stringify({ type: 'response.output_text.delta', delta: text })}\n\n` +
        'data: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":10,"output_tokens":20}}}\n\n' +
        'data: [DONE]\n\n',
    });
  });
  await page.route('https://mock-anthropic.example/**', async (route) => {
    const body = route.request().postData() ?? '';
    requestBodies.push(body);
    const partialJson = '{"merchant":"未完整"';
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":0}}}\n\n' +
        `event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: partialJson } })}\n\n` +
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"max_tokens"},"usage":{"output_tokens":8192}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await seedConnectedConfigs(page, true);
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(validPngFile);
  await page.getByLabel('最大输出 Token').selectOption('8192');
  await page.getByRole('button', { name: '开始识别' }).click();

  await expect(page.locator('article')).toHaveCount(3);
  const firstCard = page.locator('article').filter({
    has: page.getByRole('heading', { name: 'OpenAI Mock', exact: true }),
  });
  const truncatedCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Anthropic Mock' }) });
  await expect(firstCard.getByRole('table', { name: 'JSON 对象数组表格' })).toBeVisible();
  await expect(firstCard.getByRole('columnheader', { name: '序号' })).toBeVisible();
  await firstCard.getByRole('button', { name: '原文', exact: true }).click();
  await expect(firstCard.getByLabel('JSON 原文')).toContainText('very_long_column_name');
  await firstCard.getByRole('button', { name: '复制原文', exact: true }).click();
  await expect(firstCard.getByText('原文已复制')).toBeVisible();
  await firstCard.getByRole('button', { name: '准确' }).click();
  await expect(page.getByText('评价已保存')).toBeVisible();
  await expect(truncatedCard.getByRole('alert')).toContainText('内容可能不完整');
  await expect(truncatedCard.getByLabel('模型输出')).toContainText('{"merchant":"未完整"');
  expect(requestBodies).toHaveLength(3);
  expect(requestBodies.every((body) => /"max_(?:output_)?tokens":8192/.test(body))).toBe(true);
  for (const viewport of supportedViewports) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    await expect(firstCard.getByRole('button', { name: '表格', exact: true })).toBeVisible();
  }

  await page.getByRole('link', { name: '历史记录' }).click();
  await page.locator('section a').first().click();
  await expect(page.getByText('最大输出 Token：8192')).toBeVisible();
  await expect(page.getByText('内容可能不完整')).toBeVisible();
  for (const viewport of supportedViewports) {
    await page.setViewportSize(viewport);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
  }
});

test('cancels one model and retries it from the original snapshot', async ({ page }) => {
  let openAiAttempt = 0;
  await page.route('https://mock-openai.example/**', async (route) => {
    openAiAttempt += 1;
    if (openAiAttempt === 1) {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    try {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        headers: { 'access-control-allow-origin': '*' },
        body:
          'data: {"type":"response.output_text.delta","delta":"重试成功"}\n\n' +
          'data: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":10,"output_tokens":5}}}\n\n' +
          'data: [DONE]\n\n',
      });
    } catch {
      // The first route is expected to be aborted by the user action.
    }
  });
  await page.route('https://mock-anthropic.example/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":0}}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"兄弟模型完成"}}\n\n' +
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":7}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await seedConnectedConfigs(page);
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(validPngFile);
  await page.getByRole('button', { name: '开始识别' }).click();
  const openAiCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'OpenAI Mock' }) });
  await openAiCard.getByRole('button', { name: '取消该模型' }).click();
  await expect(openAiCard.getByText('已取消')).toBeVisible();
  await openAiCard.getByRole('button', { name: '使用原快照重试' }).click();
  await expect(openAiCard.getByText('重试成功')).toBeVisible();
  await expect(openAiCard.getByText('第 2 次尝试')).toBeVisible();
});

test('keeps unready models visible with a reason and direct configuration action', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await expect(page.getByText('0 / 2 个模型已就绪')).toBeVisible();
  await expect(page.getByText('GPT-4.1 mini：尚未填写 API Key')).toBeVisible();
  await expect(page.getByRole('button', { name: '配置模型' })).toBeVisible();
  await expect(page.getByRole('button', { name: '开始识别' })).toBeDisabled();

  const trigger = page.getByRole('button', { name: /添加模型/ });
  await trigger.click();
  const picker = page.getByRole('dialog', { name: '选择比较模型' });
  await expect(picker.getByRole('checkbox')).toHaveCount(0);
  await picker.getByRole('button', { name: '配置 GPT-4.1 mini' }).click();
  const sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByLabel('显示名称')).toHaveValue('GPT-4.1 mini');
  await sheet.getByRole('button', { name: '关闭模型配置' }).click();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();
});

for (const viewport of supportedViewports) {
  test(`keeps controls reachable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '上传图片' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '识别配置' })).toBeVisible();
    await expect(page.getByRole('button', { name: '开始识别' })).toBeVisible();
    const trigger = page.getByRole('button', { name: /添加模型/ });
    await trigger.click();
    const picker = page.getByRole('dialog', { name: '选择比较模型' });
    await expect(picker).toBeVisible();
    const bounds = await picker.boundingBox();
    if (!bounds) throw new Error('模型选择浮层没有可见边界');
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    await page.keyboard.press('Escape');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
}
