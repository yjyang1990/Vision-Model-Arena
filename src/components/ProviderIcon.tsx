import { BracketsCurly, OpenAiLogo } from '@phosphor-icons/react';

import type { ProviderKind } from '@/core/model-config';
import { cn } from '@/lib/cn';

interface ProviderIconProps {
  provider: ProviderKind;
  size?: 'small' | 'default';
}

export function ProviderIcon({ provider, size = 'default' }: ProviderIconProps) {
  const iconSize = size === 'small' ? 17 : 22;
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-[10px] text-white',
        size === 'small' ? 'size-7' : 'size-9',
        provider === 'openai' ? 'bg-[#0d8d83]' : 'bg-[#d97736]',
      )}
      aria-hidden="true"
    >
      {provider === 'openai' ? (
        <OpenAiLogo size={iconSize} weight="regular" />
      ) : (
        <BracketsCurly size={iconSize} weight="bold" />
      )}
    </span>
  );
}
