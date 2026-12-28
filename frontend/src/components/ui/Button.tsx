import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/format';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: React.ReactNode;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-forest-700 hover:bg-forest-600 active:bg-forest-800 text-white shadow-sm dark:bg-forest-600 dark:hover:bg-forest-500 border border-transparent',
  secondary:
    'bg-forest-50 hover:bg-forest-100 text-forest-800 dark:bg-forest-900/60 dark:hover:bg-forest-900 dark:text-forest-200 border border-forest-200 dark:border-forest-800',
  outline:
    'bg-white hover:bg-[#f0f5f2] text-[#102019] dark:bg-[#0d1b16] dark:hover:bg-[#13261f] dark:text-[#eaf3ef] border border-[#c7d7cf] dark:border-[#244236]',
  ghost:
    'bg-transparent hover:bg-forest-50/80 text-[#354c42] dark:hover:bg-forest-950/80 dark:text-[#a8c2b7] border border-transparent',
  danger:
    'bg-terracotta-600 hover:bg-terracotta-500 text-white shadow-sm border border-transparent',
  gold:
    'bg-gold-500 hover:bg-gold-600 text-white shadow-sm border border-transparent',
};

const sizeClasses: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-forest-500/40 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : icon ? <span className="shrink-0">{icon}</span> : null}
      {children}
    </button>
  );
}
