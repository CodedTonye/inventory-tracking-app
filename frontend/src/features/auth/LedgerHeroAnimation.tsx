import React, { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BookOpen, Boxes, ShieldCheck, Sparkles } from 'lucide-react';

interface StockItem {
  sku: string;
  name: string;
  qty: number;
  max: number;
  unitCost: number;
}

interface LedgerPulse {
  id: number;
  sku: string;
  name: string;
  type: 'PURCHASE' | 'SALE' | 'RETURN';
  delta: number;
  balance: number;
  time: string;
}

interface HeroState {
  step: number;
  activeSku: string;
  stocks: StockItem[];
  ledger: LedgerPulse[];
}

const INITIAL_STATE: HeroState = {
  step: 0,
  activeSku: 'OIL-1L',
  stocks: [
    { sku: 'RICE-5K', name: 'Basmati Rice 5kg', qty: 42, max: 60, unitCost: 16500 },
    { sku: 'OIL-1L', name: 'Olive Oil 1L', qty: 18, max: 40, unitCost: 11500 },
    { sku: 'COF-1K', name: 'Espresso Beans 1kg', qty: 11, max: 30, unitCost: 19000 },
  ],
  ledger: [
    { id: 103, sku: 'RICE-5K', name: 'Basmati Rice 5kg', type: 'PURCHASE', delta: 20, balance: 42, time: 'Just now' },
    { id: 102, sku: 'COF-1K', name: 'Espresso Beans 1kg', type: 'SALE', delta: -4, balance: 11, time: '1m ago' },
    { id: 101, sku: 'OIL-1L', name: 'Olive Oil 1L', type: 'SALE', delta: -3, balance: 18, time: '3m ago' },
    { id: 100, sku: 'RICE-5K', name: 'Basmati Rice 5kg', type: 'RETURN', delta: 2, balance: 22, time: '5m ago' },
  ],
};

const SCRIPTED_EVENTS: { sku: string; type: 'PURCHASE' | 'SALE' | 'RETURN'; delta: number }[] = [
  { sku: 'OIL-1L', type: 'SALE', delta: -6 },
  { sku: 'COF-1K', type: 'PURCHASE', delta: +14 },
  { sku: 'RICE-5K', type: 'SALE', delta: -8 },
  { sku: 'OIL-1L', type: 'PURCHASE', delta: +18 },
  { sku: 'COF-1K', type: 'SALE', delta: -5 },
  { sku: 'RICE-5K', type: 'RETURN', delta: +4 },
];

export function LedgerHeroAnimation() {
  const [hero, setHero] = useState<HeroState>(INITIAL_STATE);

  useEffect(() => {
    const interval = setInterval(() => {
      setHero((prev) => {
        const ev = SCRIPTED_EVENTS[prev.step % SCRIPTED_EVENTS.length];
        let newBal = 0;
        let itemName = ev.sku;
        const nextStocks = prev.stocks.map((s) => {
          if (s.sku !== ev.sku) return s;
          itemName = s.name;
          const computed = Math.max(4, Math.min(s.max, s.qty + ev.delta));
          newBal = computed;
          return { ...s, qty: computed };
        });
        const nextRow: LedgerPulse = {
          id: 200 + prev.step,
          sku: ev.sku,
          name: itemName,
          type: ev.type,
          delta: ev.delta,
          balance: newBal,
          time: 'Live',
        };
        return {
          step: prev.step + 1,
          activeSku: ev.sku,
          stocks: nextStocks,
          ledger: [nextRow, ...prev.ledger.slice(0, 3)],
        };
      });
    }, 2600);
    return () => clearInterval(interval);
  }, []);

  const { stocks, activeSku, ledger } = hero;
  const totalValue = stocks.reduce((acc, s) => acc + s.qty * s.unitCost, 0);
  const totalUnits = stocks.reduce((acc, s) => acc + s.qty, 0);

  return (
    <div className="relative z-10 w-full max-w-xl mx-auto space-y-3.5">
      {/* Live Warehouse Stock Shelves */}
      <div className="grid grid-cols-3 gap-2.5">
        {stocks.map((s) => {
          const pct = Math.round((s.qty / s.max) * 100);
          const isLow = pct <= 40;
          const isActive = activeSku === s.sku;
          return (
            <div
              key={s.sku}
              className={`rounded-2xl p-3 border backdrop-blur-md transition-all duration-500 ${
                isActive
                  ? 'bg-white/[0.14] border-gold-300/70 shadow-lg shadow-black/25 -translate-y-1'
                  : 'bg-white/[0.06] border-white/12'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-mono text-forest-200/80">{s.sku}</span>
                <span
                  className={`w-2 h-2 rounded-full transition-all ${
                    isActive ? 'bg-gold-400 scale-125' : isLow ? 'bg-terracotta-500' : 'bg-emerald-400'
                  }`}
                />
              </div>
              <p className="text-xs font-bold text-white truncate mt-1">{s.name}</p>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg font-extrabold font-mono tabular-nums text-white transition-all">{s.qty}</span>
                <span className="text-[10px] text-forest-200/70 font-mono">/ {s.max}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-black/30 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    isLow ? 'bg-gold-400' : 'bg-gradient-to-r from-emerald-400 to-forest-300'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Animated SVG Data Flow Connectors: Stocks -> Ledger */}
      <div className="relative h-7 flex items-center justify-center -my-1">
        <svg viewBox="0 0 420 34" className="w-full h-8 overflow-visible" aria-hidden="true">
          <path
            d="M70 2 C 70 20, 210 14, 210 32"
            fill="none"
            stroke={activeSku === 'RICE-5K' ? '#f3d88c' : '#42a486'}
            strokeWidth={activeSku === 'RICE-5K' ? '2.4' : '1.4'}
            strokeOpacity={activeSku === 'RICE-5K' ? '0.95' : '0.45'}
            className="animate-dash-flow transition-all duration-300"
          />
          <path
            d="M210 2 L 210 32"
            fill="none"
            stroke={activeSku === 'OIL-1L' ? '#f3d88c' : '#42a486'}
            strokeWidth={activeSku === 'OIL-1L' ? '2.4' : '1.4'}
            strokeOpacity={activeSku === 'OIL-1L' ? '0.95' : '0.45'}
            className="animate-dash-flow transition-all duration-300"
          />
          <path
            d="M350 2 C 350 20, 210 14, 210 32"
            fill="none"
            stroke={activeSku === 'COF-1K' ? '#f3d88c' : '#42a486'}
            strokeWidth={activeSku === 'COF-1K' ? '2.4' : '1.4'}
            strokeOpacity={activeSku === 'COF-1K' ? '0.95' : '0.45'}
            className="animate-dash-flow transition-all duration-300"
          />
          <circle cx="210" cy="32" r="4" fill="#f3d88c" className="animate-shimmer-pulse" />
        </svg>
      </div>

      {/* Animated Central Open Ledger Card (strictly 4 visible rows) */}
      <div className="animate-float-slow rounded-2xl bg-[#041f18]/90 border border-emerald-400/25 shadow-2xl shadow-black/40 overflow-hidden backdrop-blur-xl">
        <div className="px-4 py-3 bg-gradient-to-r from-forest-800/90 to-forest-900/90 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-forest-500/30 border border-forest-300/30 flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-gold-300" />
            </div>
            <div>
              <p className="text-xs font-extrabold tracking-wide text-white">Immutable Stock Ledger</p>
              <p className="text-[10px] text-forest-200/70">Every movement locked &amp; audited in real time</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            LIVE SYNC
          </span>
        </div>

        <div className="divide-y divide-white/[0.06] px-4 py-1">
          {ledger.map((row, index) => {
            const positive = row.delta > 0;
            return (
              <div
                key={row.id}
                className={`py-2 flex items-center justify-between gap-3 ${
                  index === 0 ? 'animate-ledger-row' : 'opacity-80'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      positive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/25'
                        : 'bg-terracotta-500/20 text-red-300 border border-red-400/25'
                    }`}
                  >
                    {positive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-white truncate">{row.name}</p>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider ${
                          row.type === 'PURCHASE'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : row.type === 'RETURN'
                            ? 'bg-gold-400/20 text-gold-200'
                            : 'bg-teal-500/20 text-teal-200'
                        }`}
                      >
                        {row.type}
                      </span>
                    </div>
                    <p className="text-[10px] font-mono text-forest-200/60">
                      {row.sku} · {row.time}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-xs font-extrabold font-mono tabular-nums ${
                      positive ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {positive ? `+${row.delta}` : row.delta}
                  </p>
                  <p className="text-[10px] font-mono text-forest-200/60 tabular-nums">Bal {row.balance}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-4 py-2.5 bg-white/[0.04] border-t border-white/10 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-[10px] text-forest-200/65 flex items-center justify-center gap-1">
              <Boxes className="w-3 h-3 text-forest-300" /> Stock Units
            </p>
            <p className="text-xs font-extrabold font-mono text-white tabular-nums mt-0.5">{totalUnits} units</p>
          </div>
          <div className="border-x border-white/10">
            <p className="text-[10px] text-forest-200/65 flex items-center justify-center gap-1">
              <Sparkles className="w-3 h-3 text-gold-400" /> Stock Value
            </p>
            <p className="text-xs font-extrabold font-mono text-gold-200 tabular-nums mt-0.5">
              ₦{totalValue.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-forest-200/65 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-300" /> Integrity
            </p>
            <p className="text-xs font-extrabold text-emerald-300 mt-0.5">100% Synced</p>
          </div>
        </div>
      </div>
    </div>
  );
}
