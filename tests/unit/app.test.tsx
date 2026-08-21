import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { getPromptPreset } from '@/core/arena/presets';

describe('application UI', () => {
  beforeAll(() => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:test') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  });

  it('matches the approved arena structure and keeps API Key masked', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: '上传图片' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '识别配置' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '识别结果' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /模型接入/ }));
    expect(screen.getByRole('dialog', { name: '模型与 API 配置' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '关闭模型配置' })).toHaveFocus();
    expect(screen.getByLabelText('API Key')).toHaveAttribute('type', 'password');
    expect(screen.queryByText(/可信设备/)).not.toBeInTheDocument();
    expect(screen.queryByText(/明文持久化/)).not.toBeInTheDocument();
  });

  it('asks before replacing an edited prompt with a preset', async () => {
    const user = userEvent.setup();
    render(<App />);
    const prompt = await screen.findByLabelText('统一识别指令');
    await user.clear(prompt);
    await user.type(prompt, '我自己编辑的内容');
    const preset = screen.getByLabelText('提示词预设');
    await user.selectOptions(preset, 'ocr');
    expect(screen.getByRole('alertdialog', { name: '覆盖当前提示词？' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '取消' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: '覆盖提示词' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: '取消' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: '覆盖提示词' }));
    expect(prompt).toHaveValue(getPromptPreset('ocr').prompt);
    expect(preset).toHaveFocus();
  });

  it('allows testing a complete draft configuration before saving it', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /模型接入/ }));
    await user.click(screen.getByRole('button', { name: '新增模型' }));
    await user.type(screen.getByLabelText('显示名称'), 'Draft model');
    await user.clear(screen.getByLabelText(/API Base URL/));
    await user.type(screen.getByLabelText(/API Base URL/), 'https://example.com/v1');
    await user.type(screen.getByLabelText('API Key'), 'draft-key');
    await user.type(screen.getByLabelText('模型 ID'), 'draft-model');

    expect(screen.getByRole('button', { name: '测试连接' })).toBeEnabled();
  });
});
