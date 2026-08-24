import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    expect(await screen.findByRole('dialog', { name: '模型与 API 配置' })).toBeInTheDocument();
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

  it('shows official defaults with an explicit currency per 1M Tokens unit', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /模型接入/ }));
    await user.click(screen.getByText('Token 价格（可选）'));
    expect(screen.getByText('官方默认')).toBeInTheDocument();
    expect(screen.getByText('USD / 1M Tokens')).toBeInTheDocument();
    expect(screen.getByText(/当前估算：USD 0.4 输入 \/ 1M Tokens/)).toHaveTextContent(
      'USD 1.6 输出 / 1M Tokens',
    );
    expect(screen.getByText(/单位固定为每 1M Tokens（100 万 Token）/)).toBeInTheDocument();
    expect(screen.getByLabelText('输入价格（USD / 1M Tokens）')).toHaveValue(0.4);
    expect(screen.getByLabelText('输出价格（USD / 1M Tokens）')).toHaveValue(1.6);
  });

  it('clears provider pricing until a model is selected and then follows that exact model', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /模型接入/ }));
    await screen.findByRole('dialog', { name: '模型与 API 配置' });
    await user.selectOptions(screen.getByRole('combobox', { name: /服务商/ }), 'qwen');

    const modelId = await screen.findByRole('combobox', { name: '模型 ID' });
    expect(modelId).toHaveValue('');
    expect(screen.getByText('未配置')).toBeInTheDocument();

    await user.type(modelId, 'qwen3-vl-plus');
    await user.click(screen.getByRole('option', { name: /^qwen3-vl-plus / }));
    await waitFor(() => expect(screen.getByText('官方默认')).toBeInTheDocument());
    await user.click(screen.getByText('Token 价格（可选）'));
    expect(screen.getByLabelText('输入价格（CNY / 1M Tokens）')).toHaveValue(1);
    expect(screen.getByLabelText('输出价格（CNY / 1M Tokens）')).toHaveValue(10);

    await user.clear(modelId);
    await user.type(modelId, 'qwen3-vl-flash');
    await user.click(screen.getByRole('option', { name: /^qwen3-vl-flash / }));
    await waitFor(() =>
      expect(screen.getByLabelText('输入价格（CNY / 1M Tokens）')).toHaveValue(0.15),
    );
    expect(screen.getByLabelText('输出价格（CNY / 1M Tokens）')).toHaveValue(1.5);
  });

  it('searches exact official IDs, autofills their prices, and allows custom overrides', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /模型接入/ }));
    const modelId = await screen.findByRole('combobox', { name: '模型 ID' });
    expect(modelId).toHaveAttribute('aria-autocomplete', 'list');
    await user.clear(modelId);
    await user.type(modelId, 'gpt-5.6-luna');
    const option = screen.getByRole('option', { name: /gpt-5.6-luna/ });
    expect(option).toHaveTextContent('USD 0.2 输入');
    expect(option).toHaveTextContent('/ 1M Tokens');
    await user.click(option);

    await waitFor(() => expect(screen.getByText('官方默认')).toBeInTheDocument());
    await user.click(screen.getByText('Token 价格（可选）'));
    expect(screen.getByLabelText('输入价格（USD / 1M Tokens）')).toHaveValue(0.2);
    expect(screen.getByLabelText('输出价格（USD / 1M Tokens）')).toHaveValue(1.2);

    const inputPrice = screen.getByLabelText('输入价格（USD / 1M Tokens）');
    await user.clear(inputPrice);
    await user.type(inputPrice, '0.3');
    expect(screen.getByText('自定义')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/API Base URL/), '/');
    expect(screen.getByText('自定义')).toBeInTheDocument();
    expect(screen.getByLabelText('输入价格（USD / 1M Tokens）')).toHaveValue(0.3);

    await user.click(screen.getByRole('checkbox', { name: '配置 Token 价格' }));
    expect(screen.getByText('未配置')).toBeInTheDocument();
    await user.click(modelId);
    await user.click(screen.getByRole('option', { name: /gpt-5.6-luna/ }));
    await waitFor(() => expect(screen.getByText('官方默认')).toBeInTheDocument());
    expect(screen.getByLabelText('输入价格（USD / 1M Tokens）')).toHaveValue(0.2);

    await user.clear(modelId);
    await user.type(modelId, 'outside-official-catalog');
    await waitFor(() => expect(screen.getByText('未配置')).toBeInTheDocument());
    expect(screen.getByText(/仍可保留并保存该自定义模型 ID/)).toBeInTheDocument();
  });

  it('keeps custom OpenAI-compatible model IDs as a plain free input', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /模型接入/ }));
    await screen.findByRole('dialog', { name: '模型与 API 配置' });
    await user.selectOptions(screen.getByRole('combobox', { name: /服务商/ }), 'openai-chat');
    expect(screen.queryByRole('combobox', { name: '模型 ID' })).not.toBeInTheDocument();
    const modelId = screen.getByLabelText('模型 ID');
    await user.type(modelId, 'private-vision-model');
    expect(modelId).toHaveValue('private-vision-model');
    expect(screen.getByText('未配置')).toBeInTheDocument();
  });

  it('keeps uploaded images inside a fixed non-cropping preview window', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: '上传图片' });
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();

    const signature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const imageFile = new File([signature], 'portrait.png', { type: 'image/png' });
    Object.defineProperty(imageFile, 'slice', {
      configurable: true,
      value: vi.fn(() => ({
        arrayBuffer: vi.fn(() => Promise.resolve(signature.buffer)),
      })),
    });
    await user.upload(fileInput!, imageFile);

    const preview = await screen.findByAltText('待比较图片预览');
    expect(preview).toHaveClass('h-full', 'w-full', 'object-contain');
    expect(preview.parentElement).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden');
    expect(preview.parentElement?.parentElement).toHaveClass('h-[290px]');
    fireEvent.load(preview);
  });

  it('makes the first usable action explicit and exposes one upload control', async () => {
    render(<App />);

    expect(await screen.findByText('0 / 2 个模型已就绪')).toBeInTheDocument();
    expect(screen.getByText('GPT-4.1 mini：尚未填写 API Key')).toBeInTheDocument();
    expect(screen.getByText('Claude Sonnet：尚未填写 API Key')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '配置模型' })).toHaveClass('bg-accent');
    expect(screen.getByRole('button', { name: '开始识别' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '开始识别' })).toHaveClass('bg-white');
    expect(screen.getByText('图片：待选择；模型：已选择 0 / 2')).toBeInTheDocument();

    const uploadInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(uploadInput).toHaveAttribute('hidden');
    expect(uploadInput).toHaveAttribute('aria-hidden', 'true');
    expect(uploadInput).toHaveAttribute('tabindex', '-1');
    expect(screen.getAllByRole('button', { name: /选择图片或拖放到这里/ })).toHaveLength(1);
    expect(screen.getByRole('link', { name: '历史记录' })).toHaveAttribute(
      'aria-label',
      '历史记录',
    );
    expect(screen.getByRole('link', { name: '视觉模型竞技场首页' })).toBeInTheDocument();
  });

  it('controls the model picker and isolates the application while configuration is open', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('0 / 2 个模型已就绪');

    const trigger = screen.getByRole('button', { name: /添加模型/ });
    await user.click(trigger);
    const picker = screen.getByRole('dialog', { name: '选择比较模型' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(picker.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: '选择比较模型' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: '配置 GPT-4.1 mini' }));
    expect(await screen.findByRole('dialog', { name: '模型与 API 配置' })).toBeInTheDocument();
    const applicationContent = document.querySelector('[data-application-content]');
    expect(applicationContent).toHaveAttribute('inert');
    expect(applicationContent).toHaveAttribute('aria-hidden', 'true');

    await user.click(screen.getByRole('button', { name: '关闭模型配置' }));
    expect(applicationContent).not.toHaveAttribute('inert');
    expect(applicationContent).not.toHaveAttribute('aria-hidden');
    expect(trigger).toHaveFocus();
  });

  it('offers a useful return action when history is empty', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: '上传图片' });

    await user.click(screen.getByRole('link', { name: '历史记录' }));
    expect(await screen.findByText('还没有运行记录')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '导出 JSON' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '清空历史' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: '开始一次对比' }));
    expect(await screen.findByRole('heading', { name: '上传图片' })).toBeInTheDocument();
  });
});
