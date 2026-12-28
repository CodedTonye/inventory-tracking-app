import React, { useEffect, useState } from 'react';
import { formatMoney } from '../../utils/format';

function useCountUp(target: number, durationMs = 750): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const safeTarget = Number.isFinite(target) ? target : 0;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setValue(safeTarget);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(safeTarget * eased);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setValue(safeTarget);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
}

export function AnimatedMoney({ amount, currency = 'NGN' }: { amount: number | null | undefined; currency?: string }) {
  const animated = useCountUp(Number(amount ?? 0), 800);
  return <>{formatMoney(animated, currency)}</>;
}

export function AnimatedInt({ value }: { value: number }) {
  const animated = useCountUp(value, 850);
  return <>{Math.round(animated)}</>;
}
