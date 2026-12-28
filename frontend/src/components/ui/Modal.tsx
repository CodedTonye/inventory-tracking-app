import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/format';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}

const sizeClasses = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({ open, onClose, title, subtitle, size = 'md', children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#04120d]/60 dark:bg-black/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 w-full bg-white dark:bg-[#0d1b16] border border-[#d6e2dc] dark:border-[#1f392f] rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden',
          sizeClasses[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#e2ece7] dark:border-[#1a3128]">
          <div>
            <h2 className="text-lg font-bold text-[#102019] dark:text-[#eaf3ef]">{title}</h2>
            {subtitle && <p className="text-xs text-[#597166] dark:text-[#8ba89c] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#597166] hover:text-[#102019] hover:bg-forest-50 dark:text-[#8ba89c] dark:hover:text-white dark:hover:bg-forest-950 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
