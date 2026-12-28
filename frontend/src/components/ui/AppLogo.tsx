import React from 'react';
import { cn } from '../../utils/format';

/** Bespoke Open Ledger / Accounting Book brand icon for Inventory App. */
export function AppLogo({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const svg = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  return (
    <div
      className={cn(
        'bg-gradient-to-br from-forest-400 via-forest-600 to-forest-800 flex items-center justify-center shadow-md shadow-black/25 ring-1 ring-white/20 shrink-0',
        box,
        className
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className={cn('text-white', svg)} aria-hidden="true">
        {/* Open ledger book cover & spine */}
        <path
          d="M2.75 6.25C2.75 5.145 3.645 4.25 4.75 4.25H8.5C10.157 4.25 11.5 5.593 11.5 7.25V19.25C11.5 18.145 10.605 17.25 9.5 17.25H4.75C3.645 17.25 2.75 16.355 2.75 15.25V6.25Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M21.25 6.25C21.25 5.145 20.355 4.25 19.25 4.25H15.5C13.843 4.25 12.5 5.593 12.5 7.25V19.25C12.5 18.145 13.395 17.25 14.5 17.25H19.25C20.355 17.25 21.25 16.355 21.25 15.25V6.25Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Ledger ruled lines */}
        <path d="M5.5 8.5H9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
        <path d="M5.5 11.5H9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        <path d="M15 8.5H18.5" stroke="#f3d88c" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M15 11.5H18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
        {/* Gold bookmark ribbon */}
        <path d="M15.25 4.25V7.1L16.5 6.3L17.75 7.1V4.25" fill="#f3d88c" />
      </svg>
    </div>
  );
}
