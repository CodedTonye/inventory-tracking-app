import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../utils/format';
import { IconTooltip } from './IconTooltip';

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
  hint?: string;
}

/** Password input with an optional Eye icon toggle to show/hide typed text. */
export function PasswordInput({ label, error, hint, className, id, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const inputId = id || (label ? `pw-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={cn(
            'w-full h-10 pl-3.5 pr-10 rounded-xl border text-sm transition-all',
            'bg-white dark:bg-[#091511] text-[#102019] dark:text-[#edf6f2] placeholder:text-[#869e93] dark:placeholder:text-[#4e6b60]',
            error
              ? 'border-terracotta-500 focus:ring-2 focus:ring-terracotta-500/20'
              : 'border-[#c7d7cf] dark:border-[#244236] focus:border-forest-600 dark:focus:border-forest-400 focus:ring-2 focus:ring-forest-600/20',
            'focus:outline-none',
            className
          )}
          {...props}
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
          <IconTooltip label={visible ? 'Hide password' : 'Show password'}>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? 'Hide password' : 'Show password'}
              className="p-1.5 rounded-lg text-[#647d72] hover:text-forest-700 dark:text-[#8ba89c] dark:hover:text-forest-300 hover:bg-forest-50 dark:hover:bg-forest-950/60 transition-colors"
            >
              {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </IconTooltip>
        </div>
      </div>
      {error && <p className="text-xs font-medium text-terracotta-600 dark:text-red-400">{error}</p>}
      {!error && hint && <p className="text-[11px] text-[#647d72] dark:text-[#7c9b8f]">{hint}</p>}
    </div>
  );
}
