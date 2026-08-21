import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '@/lib/cn';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'default' | 'compact';
  icon?: ReactNode;
}

const variantClasses = {
  primary:
    'border-accent bg-accent text-white shadow-[0_2px_5px_rgb(15_98_254_/_0.18)] hover:border-accent-hover hover:bg-accent-hover',
  secondary: 'border-line-strong bg-white text-ink hover:border-accent hover:text-accent',
  ghost: 'border-transparent bg-transparent text-ink hover:bg-accent-soft hover:text-accent',
  danger: 'border-[#f0b6b6] bg-white text-danger hover:bg-danger-soft',
} as const;

export function Button({
  className,
  variant = 'secondary',
  size = 'default',
  icon,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] border px-4 font-medium transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45',
        size === 'compact' && 'min-h-9 px-3 text-sm',
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
