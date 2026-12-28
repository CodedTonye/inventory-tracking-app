import React from 'react';
import { cn } from '../../utils/format';

export type BadgeTone = 'forest' | 'emerald' | 'gold' | 'danger' | 'neutral' | 'teal';

const toneClasses: Record<BadgeTone, string> = {
  forest:
    'bg-forest-100 text-forest-800 border-forest-200 dark:bg-forest-900/70 dark:text-forest-200 dark:border-forest-700/60',
  emerald:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-800/60',
  teal:
    'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/60',
  gold:
    'bg-gold-50 text-gold-700 border-gold-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  danger:
    'bg-terracotta-50 text-terracotta-700 border-terracotta-500/30 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/60',
  neutral:
    'bg-[#ebf2ee] text-[#435b50] border-[#d2dfd8] dark:bg-[#152820] dark:text-[#9cb7ab] dark:border-[#223e33]',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
