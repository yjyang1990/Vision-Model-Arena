import { BracketsCurly, OpenAiLogo } from '@phosphor-icons/react';

import type { ProviderKind } from '@/core/model-config';
import { providerPresets } from '@/core/provider-presets';
import { cn } from '@/lib/cn';

interface ProviderIconProps {
  provider: ProviderKind;
  size?: 'small' | 'default';
}

export function ProviderIcon({ provider, size = 'default' }: ProviderIconProps) {
  const iconSize = size === 'small' ? 17 : 22;
  const preset = providerPresets[provider];
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-[10px] text-white',
        size === 'small' ? 'size-7' : 'size-9',
        preset.iconClassName,
      )}
      aria-hidden="true"
    >
      {provider === 'openai' ? (
        <OpenAiLogo size={iconSize} weight="regular" />
      ) : provider === 'anthropic' ? (
        <BracketsCurly size={iconSize} weight="bold" />
      ) : (
        <span className={cn('font-semibold leading-none', size === 'small' ? 'text-[10px]' : 'text-xs')}>
          {preset.iconText}
        </span>
      )}
    </span>
  );
}
