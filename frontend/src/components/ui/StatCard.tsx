import React from 'react';
import { cn } from '../../utils/format';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'forest' | 'gold' | 'danger' | 'teal';
  compact?: boolean;
  onClick?: () => void;
}

const accentIconClasses = {
  forest: 'bg-forest-100 text-forest-800 dark:bg-forest-900/80 dark:text-forest-300 ring-1 ring-forest-200/80 dark:ring-forest-700/50',
  gold: 'bg-gold-100 text-gold-700 dark:bg-amber-950/70 dark:text-amber-300 ring-1 ring-gold-200/80 dark:ring-amber-800/50',
  danger: 'bg-terracotta-100 text-terracotta-700 dark:bg-red-950/70 dark:text-red-300 ring-1 ring-terracotta-500/20 dark:ring-red-800/50',
  teal: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 ring-1 ring-teal-200/80 dark:ring-teal-800/50',
};

const accentStripeClasses = {
  forest: 'border-l-forest-600 dark:border-l-forest-400',
  gold: 'border-l-gold-500 dark:border-l-gold-400',
  danger: 'border-l-terracotta-500 dark:border-l-terracotta-500',
  teal: 'border-l-teal-600 dark:border-l-teal-400',
};

export function StatCard({ label, value, sublabel, icon, accent = 'forest', compact = false, onClick }: StatCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'card-surface border-l-4 text-left transition-all duration-200 w-full group',
        accentStripeClasses[accent],
        compact ? 'px-4 py-3.5' : 'p-5',
        onClick &&
          'hover:border-forest-500/70 dark:hover:border-forest-500/70 hover:shadow-lg hover:shadow-forest-950/5 dark:hover:shadow-black/30 hover:-translate-y-0.5 cursor-pointer'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#526a60] dark:text-[#86a497]">
            {label}
          </p>
          <p
            className={cn(
              'font-extrabold font-mono tracking-tight tabular-nums text-[#0d1e17] dark:text-[#edf6f2] truncate',
              compact ? 'mt-1 text-xl' : 'mt-2 text-2xl'
            )}
          >
            {value}
          </p>
          {sublabel && (
            <p className="mt-0.5 text-xs text-[#5d756b] dark:text-[#85a397] leading-snug truncate">{sublabel}</p>
          )}
        </div>
        <div
          className={cn(
            'rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-105',
            compact ? 'p-2' : 'p-2.5',
            accentIconClasses[accent]
          )}
        >
          {icon}
        </div>
      </div>
    </Tag>
  );
}
