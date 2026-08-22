import type { ProviderKind } from '@/core/model-config';

export type ProviderPresetGroup = 'domestic' | 'international' | 'custom';
export type ProviderProtocol = 'openai-responses' | 'anthropic-messages' | 'openai-chat';

export interface ProviderPreset {
  provider: ProviderKind;
  label: string;
  group: ProviderPresetGroup;
  protocol: ProviderProtocol;
  protocolLabel: string;
  defaultDisplayName: string;
  defaultBaseUrl: string;
  defaultModelId: string;
  iconText: string;
  iconClassName: string;
}

export const providerPresets = {
  openai: {
    provider: 'openai',
    label: 'OpenAI',
    group: 'international',
    protocol: 'openai-responses',
    protocolLabel: 'Responses API',
    defaultDisplayName: 'GPT-4.1 mini',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModelId: 'gpt-4.1-mini',
    iconText: 'O',
    iconClassName: 'bg-[#0d8d83]',
  },
  anthropic: {
    provider: 'anthropic',
    label: 'Anthropic',
    group: 'international',
    protocol: 'anthropic-messages',
    protocolLabel: 'Messages API',
    defaultDisplayName: 'Claude Sonnet',
    defaultBaseUrl: 'https://api.anthropic.com',
    defaultModelId: 'claude-sonnet-4-6',
    iconText: 'A',
    iconClassName: 'bg-[#d97736]',
  },
  qwen: {
    provider: 'qwen',
    label: '通义千问',
    group: 'domestic',
    protocol: 'openai-chat',
    protocolLabel: '官方 OpenAI 兼容',
    defaultDisplayName: '通义千问 VL',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModelId: 'qwen3-vl-plus',
    iconText: 'Q',
    iconClassName: 'bg-[#615ced]',
  },
  minimax: {
    provider: 'minimax',
    label: 'MiniMax',
    group: 'domestic',
    protocol: 'openai-chat',
    protocolLabel: '官方 OpenAI 兼容',
    defaultDisplayName: 'MiniMax M3',
    defaultBaseUrl: 'https://api.minimaxi.com/v1',
    defaultModelId: 'MiniMax-M3',
    iconText: 'M',
    iconClassName: 'bg-[#171717]',
  },
  zhipu: {
    provider: 'zhipu',
    label: '智谱 GLM',
    group: 'domestic',
    protocol: 'openai-chat',
    protocolLabel: '官方 OpenAI 兼容',
    defaultDisplayName: '智谱 GLM Vision',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModelId: 'glm-4.6v',
    iconText: '智',
    iconClassName: 'bg-[#2468f2]',
  },
  doubao: {
    provider: 'doubao',
    label: '豆包',
    group: 'domestic',
    protocol: 'openai-chat',
    protocolLabel: '火山方舟 OpenAI 兼容',
    defaultDisplayName: '豆包视觉模型',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModelId: 'doubao-seed-2-0-pro-260215',
    iconText: '豆',
    iconClassName: 'bg-[#325cff]',
  },
  kimi: {
    provider: 'kimi',
    label: 'Kimi',
    group: 'domestic',
    protocol: 'openai-chat',
    protocolLabel: '官方 OpenAI 兼容',
    defaultDisplayName: 'Kimi Vision',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    defaultModelId: 'kimi-k2.6',
    iconText: 'K',
    iconClassName: 'bg-[#111827]',
  },
  deepseek: {
    provider: 'deepseek',
    label: 'DeepSeek',
    group: 'domestic',
    protocol: 'openai-chat',
    protocolLabel: '官方 OpenAI 兼容 · 实验视觉模型',
    defaultDisplayName: 'DeepSeek V4 Vision Exp',
    defaultBaseUrl: 'https://api.deepseek.com',
    defaultModelId: 'deepseek-v4-flash-vision-exp',
    iconText: 'D',
    iconClassName: 'bg-[#4d6bfe]',
  },
  'openai-chat': {
    provider: 'openai-chat',
    label: '自定义 OpenAI 兼容',
    group: 'custom',
    protocol: 'openai-chat',
    protocolLabel: 'Chat Completions',
    defaultDisplayName: '自定义视觉模型',
    defaultBaseUrl: '',
    defaultModelId: '',
    iconText: '{}',
    iconClassName: 'bg-[#64748b]',
  },
} as const satisfies Record<ProviderKind, ProviderPreset>;

export const providerPresetGroups = [
  {
    id: 'domestic',
    label: '国内官方',
    providers: ['qwen', 'minimax', 'zhipu', 'doubao', 'kimi', 'deepseek'],
  },
  {
    id: 'international',
    label: '国际官方',
    providers: ['openai', 'anthropic'],
  },
  {
    id: 'custom',
    label: '自定义',
    providers: ['openai-chat'],
  },
] as const satisfies ReadonlyArray<{
  id: ProviderPresetGroup;
  label: string;
  providers: readonly ProviderKind[];
}>;
