import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Trash2, HelpCircle, X } from 'lucide-react';
import { Button } from '../components/ui/Button';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'forest';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const settle = useCallback((accepted: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    resolve?.(accepted);
  }, []);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setDialog(options);
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') settle(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, settle]);

  const value = useMemo(() => confirm, [confirm]);
  const tone = dialog?.tone ?? 'danger';

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {dialog && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <div
            className="fixed inset-0 bg-[#04140f]/70 backdrop-blur-sm"
            onClick={() => settle(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white dark:bg-[#0c1a15] border border-[#d4e1da] dark:border-[#1f392f] shadow-2xl overflow-hidden animate-scale-in">
            <div className="p-5 sm:p-6 flex items-start gap-4">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  tone === 'danger'
                    ? 'bg-terracotta-100 text-terracotta-700 dark:bg-red-950/70 dark:text-red-300'
                    : tone === 'warning'
                    ? 'bg-gold-100 text-gold-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-forest-100 text-forest-800 dark:bg-forest-900/70 dark:text-forest-300'
                }`}
              >
                {tone === 'danger' ? (
                  <Trash2 className="w-5 h-5" />
                ) : tone === 'warning' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <HelpCircle className="w-5 h-5" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 id="confirm-dialog-title" className="text-base font-extrabold text-[#0d1e17] dark:text-white">
                    {dialog.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => settle(false)}
                    aria-label="Close"
                    className="p-1 rounded-lg text-[#647d72] hover:text-[#0d1e17] dark:hover:text-white hover:bg-forest-50 dark:hover:bg-forest-950"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-[#4e665c] dark:text-[#9cb7ab] leading-relaxed">
                  {dialog.message}
                </p>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 bg-[#f5f9f7] dark:bg-[#091511] border-t border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-end gap-2.5">
              <Button type="button" variant="outline" size="sm" onClick={() => settle(false)}>
                {dialog.cancelLabel ?? 'Decline'}
              </Button>
              <Button
                type="button"
                variant={tone === 'danger' ? 'danger' : tone === 'warning' ? 'gold' : 'primary'}
                size="sm"
                onClick={() => settle(true)}
              >
                {dialog.confirmLabel ?? 'Accept'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}
