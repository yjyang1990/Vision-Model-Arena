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
    await page.getByRole('button', { name: /模型接入|配置/ }).click();
    const sheet = page.getByRole('dialog', { name: '模型与 API 配置' });
    await expect(sheet.getByRole('button', { name: '关闭模型配置' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: '保存配置' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  });
}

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
