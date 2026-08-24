import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 375, height: 812 },
  { width: 768, height: 900 },
  { width: 1024, height: 900 },
  { width: 1440, height: 900 },
  { width: 1536, height: 1024 },
]) {
  test(`keeps the configuration sheet reachable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
    const opener = page.getByRole('button', { name: '模型接入', exact: true });
    await opener.click();
    const sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
    await expect(sheet.getByRole('button', { name: '关闭模型配置' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: '保存配置' })).toBeVisible();
    const applicationContent = page.locator('[data-application-content]');
    await expect(applicationContent).toHaveAttribute('inert', '');
    await expect(applicationContent).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('link', { name: '历史记录' })).toHaveCount(0);
    await page.keyboard.press('Shift+Tab');
    expect(
      await page.evaluate(() => document.activeElement?.closest('aside')?.getAttribute('aria-label')),
    ).toBe('模型与 API 配置');
    await page.mouse.click(viewport.width - 100, 34);
    await expect(page).toHaveURL('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    if (viewport.width < 640) {
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => document.activeElement?.closest('aside')?.getAttribute('aria-label')),
      ).toBe('模型与 API 配置');
      await sheet.getByRole('button', { name: '关闭模型配置' }).click();
    } else {
      await expect(sheet).toBeHidden();
    }
    await expect(applicationContent).not.toHaveAttribute('inert', '');
    await expect(opener).toBeFocused();
  });
}

test('isolates the configuration sheet while a nested confirmation is open', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await page.getByRole('button', { name: /模型接入/ }).click();
  const sheet = page.locator('aside[aria-label="模型与 API 配置"]');
  const deleteButton = sheet.getByRole('button', { name: '删除 GPT-4.1 mini' });
  await deleteButton.click();

  await expect(sheet).toHaveAttribute('inert', '');
  await expect(sheet).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('alertdialog', { name: '确认删除模型？' })).toBeVisible();
  await page.getByRole('button', { name: '取消' }).click();
  await expect(sheet).not.toHaveAttribute('inert', '');
  await expect(sheet).not.toHaveAttribute('aria-hidden', 'true');
  await expect(deleteButton).toBeFocused();
});

test('saves a masked key, performs a visual connection test, and persists a third model', async ({
  page,
}) => {
  let authorization = '';
  await page.route('https://api.openai.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'authorization,content-type',
          'access-control-allow-methods': 'POST,OPTIONS',
        },
      });
      return;
    }
    authorization = route.request().headers().authorization ?? '';
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'data: {"type":"response.output_text.delta","delta":"ok"}\n\n' +
        'data: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":2,"output_tokens":1}}}\n\n' +
        'data: [DONE]\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await page.getByRole('button', { name: /模型接入/ }).click();
  const sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
  await sheet.getByRole('button', { name: 'GPT-4.1 mini gpt-4.1-mini' }).click();
  const keyInput = sheet.locator('#model-api-key');
  await expect(keyInput).toHaveAttribute('type', 'password');
  await keyInput.fill('e2e-config-secret-key');
  await expect(sheet.getByRole('button', { name: '测试连接' })).toBeEnabled();
  await sheet.getByRole('button', { name: '测试连接' }).click();
  await expect(sheet.getByText('连接成功').first()).toBeVisible();
  expect(authorization).toBe('Bearer e2e-config-secret-key');
  await sheet.getByRole('button', { name: '保存配置' }).click();
  await expect(sheet.getByText('配置已保存到当前浏览器')).toBeVisible();
  await sheet.getByRole('button', { name: '停用 GPT-4.1 mini' }).click();
  await expect(sheet.getByRole('button', { name: '启用 GPT-4.1 mini' })).toBeVisible();
  await sheet.getByRole('button', { name: '启用 GPT-4.1 mini' }).click();
  await expect(sheet.getByRole('button', { name: '停用 GPT-4.1 mini' })).toBeVisible();

  await sheet.getByRole('button', { name: '新增模型' }).click();
  await sheet.getByLabel('显示名称').fill('第三个视觉模型');
  await sheet.getByLabel('API Base URL').fill('https://third-model.example/v1');
  await sheet.locator('#model-api-key').fill('third-model-secret-key');
  await sheet.getByLabel('模型 ID').fill('vision-third');
  await expect(sheet.getByRole('button', { name: '测试连接' })).toBeEnabled();
  await sheet.getByRole('button', { name: '保存配置' }).click();
  await expect(sheet.getByText('配置已保存到当前浏览器')).toBeVisible();
  await sheet.getByRole('button', { name: '关闭模型配置' }).click();

  await page.reload();
  await page.getByRole('button', { name: /模型接入/ }).click();
  await expect(page.getByRole('dialog', { name: '模型与 API 配置' }).getByText('第三个视觉模型')).toBeVisible();
  await page
    .getByRole('dialog', { name: '模型与 API 配置' })
    .getByRole('button', { name: 'GPT-4.1 mini gpt-4.1-mini' })
    .click();
  await expect(page.getByRole('dialog', { name: '模型与 API 配置' }).locator('#model-api-key')).toHaveValue(
    'e2e-config-secret-key',
  );
  await expect(page.getByText(/可信设备/)).toHaveCount(0);
});

test('searches an official model price, labels the 1M Token unit, and preserves a custom override', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await page.getByRole('button', { name: /模型接入/ }).click();
  let sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
  const modelId = sheet.getByRole('combobox', { name: '模型 ID' });
  await modelId.fill('gpt-5.6-luna');
  const candidate = sheet.getByRole('option', { name: /gpt-5.6-luna/ });
  await expect(candidate).toContainText('USD 0.2 输入');
  await expect(candidate).toContainText('/ 1M Tokens');
  await modelId.press('Enter');

  await sheet.getByText('Token 价格（可选）').click();
  await expect(sheet.getByText('官方默认')).toBeVisible();
  await expect(sheet.getByText('USD / 1M Tokens', { exact: true })).toBeVisible();
  const inputPrice = sheet.getByLabel(/输入价格（USD \/ 1M Tokens）/);
  await expect(inputPrice).toHaveValue('0.2');
  await expect(sheet.getByLabel(/输出价格（USD \/ 1M Tokens）/)).toHaveValue('1.2');
  await inputPrice.fill('0.3');
  await expect(sheet.locator('summary').getByText('自定义')).toBeVisible();
  await sheet.getByRole('button', { name: '保存配置' }).click();
  await expect(sheet.getByText('配置已保存到当前浏览器')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: /模型接入/ }).click();
  sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
  await expect(sheet.locator('summary').getByText('自定义')).toBeVisible();
  await sheet.getByText('Token 价格（可选）').click();
  await expect(sheet.getByLabel(/输入价格（USD \/ 1M Tokens）/)).toHaveValue('0.3');
  await expect(sheet.getByLabel(/输出价格（USD \/ 1M Tokens）/)).toHaveValue('1.2');
});

test('prices explicitly selected domestic models, clears a cross-origin key, and tests MiniMax via native Chat', async ({
  page,
}) => {
  let requestUrl = '';
  let requestBody = '';
  let requestHeaders: Record<string, string> = {};
  await page.route('https://api.minimaxi.com/**', async (route) => {
    requestUrl = route.request().url();
    requestBody = route.request().postData() ?? '';
    requestHeaders = route.request().headers();
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body:
        'data: {"choices":[{"delta":{"content":"连接正常"},"finish_reason":null}]}\n\n' +
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\n' +
        'data: [DONE]\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('GPT-4.1 mini')).toHaveCount(1);
  await page.getByRole('button', { name: /模型接入/ }).click();
  const sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
  await sheet.getByRole('button', { name: '新增模型' }).click();
  const provider = sheet.getByLabel('服务商');
  const key = sheet.locator('#model-api-key');
  const baseUrl = sheet.locator('#base-url');
  const modelId = sheet.locator('#model-id');

  await key.fill('must-not-cross-origin');
  await provider.selectOption('qwen');
  await expect(key).toHaveValue('');
  await expect(baseUrl).toHaveValue('https://dashscope.aliyuncs.com/compatible-mode/v1');
  await expect(modelId).toHaveValue('');
  await expect(sheet.locator('summary').getByText('未配置')).toBeVisible();

  await modelId.fill('qwen3-vl-plus');
  await sheet.getByText('qwen3-vl-plus', { exact: true }).click();
  await expect(modelId).toHaveValue('qwen3-vl-plus');
  await sheet.getByText('Token 价格（可选）').click();
  const inputPrice = sheet.getByLabel(/输入价格（CNY \/ 1M Tokens）/);
  const outputPrice = sheet.getByLabel(/输出价格（CNY \/ 1M Tokens）/);
  await expect(sheet.getByText('官方默认')).toBeVisible();
  await expect(sheet.getByText('CNY / 1M Tokens', { exact: true })).toBeVisible();
  await expect(inputPrice).toHaveValue('1');
  await expect(outputPrice).toHaveValue('10');

  await modelId.fill('qwen3-vl-flash');
  await sheet.getByText('qwen3-vl-flash', { exact: true }).click();
  await expect(modelId).toHaveValue('qwen3-vl-flash');
  await expect(inputPrice).toHaveValue('0.15');
  await expect(outputPrice).toHaveValue('1.5');

  for (const preset of [
    {
      provider: 'zhipu',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      modelId: 'glm-4.6v',
      inputPrice: '1',
      outputPrice: '3',
    },
    {
      provider: 'doubao',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      modelId: 'doubao-seed-2-0-pro-260215',
      inputPrice: '3.2',
      outputPrice: '16',
    },
    {
      provider: 'kimi',
      baseUrl: 'https://api.moonshot.cn/v1',
      modelId: 'kimi-k2.6',
      inputPrice: '6.5',
      outputPrice: '27',
    },
    {
      provider: 'minimax',
      baseUrl: 'https://api.minimaxi.com/v1',
      modelId: 'MiniMax-M3',
      inputPrice: '2.1',
      outputPrice: '8.4',
    },
    {
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com',
      modelId: 'deepseek-v4-flash-vision-exp',
      inputPrice: '3',
      outputPrice: '9',
    },
  ]) {
    await provider.selectOption(preset.provider);
    await expect(baseUrl).toHaveValue(preset.baseUrl);
    await expect(modelId).toHaveValue('');
    await expect(sheet.locator('summary').getByText('未配置')).toBeVisible();
    await modelId.fill(preset.modelId);
    await sheet.getByText(preset.modelId, { exact: true }).click();
    await expect(modelId).toHaveValue(preset.modelId);
    await expect(inputPrice).toHaveValue(preset.inputPrice);
    await expect(outputPrice).toHaveValue(preset.outputPrice);
  }

  await provider.selectOption('minimax');
  await expect(modelId).toHaveValue('');
  await modelId.fill('MiniMax-M3');
  await sheet.getByText('MiniMax-M3', { exact: true }).click();
  await expect(modelId).toHaveValue('MiniMax-M3');
  await key.fill('minimax-e2e-secret-key');
  await sheet.getByRole('button', { name: '测试连接' }).click();
  await expect(sheet.getByText('连接成功').first()).toBeVisible();
  expect(requestUrl).toBe('https://api.minimaxi.com/v1/chat/completions');
  expect(requestHeaders.authorization).toBe('Bearer minimax-e2e-secret-key');
  expect(requestHeaders['x-stainless-lang']).toBeUndefined();
  expect(requestBody).toContain('MiniMax-M3');
  expect(requestBody).toContain('data:image/png;base64,');
});
