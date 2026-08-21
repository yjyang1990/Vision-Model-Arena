import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '@/lib/cn';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'default' | 'compact';
  icon?: ReactNode;
}

const variantClasses = {
  primary:
    'border-accent bg-accent text-white hover:border-accent-hover hover:bg-accent-hover',
  secondary: 'border-line-strong bg-white text-ink hover:border-[#bfc2cc] hover:bg-surface-soft',
  ghost: 'border-transparent bg-transparent text-ink hover:bg-accent-soft hover:text-accent',
  danger: 'border-transparent bg-danger-soft text-danger hover:border-[#f1c2c6] hover:bg-[#ffe8ea]',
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
        'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-pill)] border px-5 font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
        size === 'compact' && 'px-3 text-sm',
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
