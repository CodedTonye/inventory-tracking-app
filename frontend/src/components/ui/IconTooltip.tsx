import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../utils/format';

interface IconTooltipProps {
  label: string;
  position?: 'top' | 'bottom';
  children: React.ReactNode;
}

/**
 * Portal-based hover tooltip pill rendered directly into document.body using fixed coordinates.
 * Never clipped by overflow-y-auto modals, overflow-x-auto tables, or sticky containers.
 */
export function IconTooltip({ label, position = 'top', children }: IconTooltipProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' } | null>(null);

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceAbove = rect.top;
    const placement: 'top' | 'bottom' = position === 'top' && spaceAbove < 42 ? 'bottom' : position;
    const rawLeft = rect.left + rect.width / 2;
    const clampedLeft = Math.max(72, Math.min(window.innerWidth - 72, rawLeft));
    const top = placement === 'top' ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left: clampedLeft, placement });
  };

  const hide = () => setCoords(null);

  return (
    <span
      ref={triggerRef}
      className="inline-flex"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform: coords.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
            className="pointer-events-none z-[100]"
          >
            <span
              className={cn(
                'block whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-bold shadow-xl animate-scale-in',
                'bg-[#0b2a21] text-white dark:bg-[#edf6f2] dark:text-[#071410] border border-forest-700/60 dark:border-white/20'
              )}
            >
              {label}
            </span>
          </span>,
          document.body
        )}
    </span>
  );
}
