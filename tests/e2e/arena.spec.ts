import { expect, test, type Page } from '@playwright/test';

const imageFixture =
  '.trellis/tasks/08-21-vision-model-arena/research/design/arena-main.png';

async function seedConnectedConfigs(page: Page): Promise<void> {
  await page.evaluate(async () => {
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
  await expect(page.getByText('GPT-4.1 mini').first()).toBeVisible();
  await seedConnectedConfigs(page);
  await page.reload();
  await page.getByLabel('待比较图片预览').count();
  await page.locator('input[type="file"]').setInputFiles(imageFixture);
  await expect(page.getByText('arena-main.png')).toBeVisible();
  const prompt = await page.getByLabel('统一识别指令').inputValue();
  await page.getByRole('button', { name: '开始识别' }).click();

  await expect(page.getByText('OpenAI 已识别图片')).toBeVisible();
  await expect(page.getByText('Anthropic 已识别图片')).toBeVisible();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests.every((request) => request.body.includes(prompt))).toBe(true);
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
  await expect(page.getByText('GPT-4.1 mini').first()).toBeVisible();
  await seedConnectedConfigs(page);
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(imageFixture);
  await page.getByRole('button', { name: '开始识别' }).click();

  await expect(page.getByText('cors_or_network')).toBeVisible();
  await expect(page.getByText('兄弟模型仍然完成')).toBeVisible();
  await expect(page.getByText('1 / 2 个模型已完成')).toBeVisible();
});

test('does not allow a header-only invalid image to start a run', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini').first()).toBeVisible();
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

for (const viewport of [
  { width: 375, height: 812 },
  { width: 768, height: 900 },
  { width: 1024, height: 900 },
  { width: 1440, height: 900 },
  { width: 1536, height: 1024 },
]) {
  test(`keeps controls reachable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '上传图片' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '识别配置' })).toBeVisible();
    await expect(page.getByRole('button', { name: '开始识别' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
}
