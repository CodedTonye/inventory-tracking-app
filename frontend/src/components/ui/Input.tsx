import React from 'react';
import { cn } from '../../utils/format';

interface BaseFieldProps {
  label?: string;
  error?: string;
  hint?: string;
}

const inputBase =
  'w-full rounded-xl border bg-white dark:bg-[#091511] px-3.5 py-2.5 text-sm text-[#102019] dark:text-[#eaf3ef] placeholder:text-[#7c9489] dark:placeholder:text-[#5c786c] border-[#c7d7cf] dark:border-[#244236] focus:border-forest-600 dark:focus:border-forest-400 focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all disabled:opacity-60';

export function Input({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: BaseFieldProps & React.InputHTMLAttributes<HTMLInputElement>) {
  const fieldId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">
          {label}
        </label>
      )}
      <input
        id={fieldId}
        className={cn(inputBase, error && 'border-terracotta-500 focus:border-terracotta-500 focus:ring-terracotta-500/20', className)}
        {...props}
      />
      {error ? (
        <p className="text-xs font-medium text-terracotta-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#647d72] dark:text-[#7c998d]">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  error,
  hint,
  className,
  id,
  children,
  ...props
}: BaseFieldProps & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const fieldId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">
          {label}
        </label>
      )}
      <select
        id={fieldId}
        className={cn(inputBase, error && 'border-terracotta-500', className)}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="text-xs font-medium text-terracotta-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#647d72] dark:text-[#7c998d]">{hint}</p>
      ) : null}
    </div>
  );
}

export function Textarea({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: BaseFieldProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const fieldId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={cn(inputBase, 'min-h-[80px] resize-y', error && 'border-terracotta-500', className)}
        {...props}
      />
      {error ? (
        <p className="text-xs font-medium text-terracotta-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#647d72] dark:text-[#7c998d]">{hint}</p>
      ) : null}
    </div>
  );
}
