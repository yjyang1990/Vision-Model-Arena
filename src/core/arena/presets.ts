export const promptPresetIds = ['open-understanding', 'ocr', 'structured-extraction'] as const;
export type PromptPresetId = (typeof promptPresetIds)[number];

export interface PromptPreset {
  id: PromptPresetId;
  label: string;
  description: string;
  version: number;
  prompt: string;
}

export const promptPresets: readonly PromptPreset[] = [
  {
    id: 'open-understanding',
    label: '开放式图片理解',
    description: '描述画面、主体、文字和重要细节',
    version: 1,
    prompt:
      '请全面理解这张图片。描述主要内容、场景、对象及其关系，并提取重要的可见文字与可能影响理解的细节。对于无法确认的内容，请明确说明不确定。',
  },
  {
    id: 'ocr',
    label: 'OCR 原文提取',
    description: '按阅读顺序提取所有可见文字',
    version: 1,
    prompt:
      '请提取图片中所有清晰可见的文字，尽量保持原有阅读顺序、换行和段落结构。不要改写或总结；看不清的字符请用 [无法辨认] 标记。',
  },
  {
    id: 'structured-extraction',
    label: '结构化字段提取',
    description: '根据图片内容整理可确认字段',
    version: 1,
    prompt:
      '请先判断图片所展示的内容类型，再提取能够确认的关键字段。使用清晰的 JSON 对象输出，字段名使用中文；无法确认的字段设为 null，并在 notes 数组中记录不确定或缺失信息。',
  },
] as const;

export const defaultPromptPreset: PromptPreset = promptPresets[0]!;

export function getPromptPreset(id: PromptPresetId): PromptPreset {
  return promptPresets.find((preset) => preset.id === id) ?? defaultPromptPreset;
}
