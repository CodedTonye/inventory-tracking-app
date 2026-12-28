import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BrainCircuit,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  Lightbulb,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Wallet,
  Boxes,
  HandCoins,
  Award,
} from 'lucide-react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { BusinessAnalysisResponse } from '../../types/api';
import { formatDateTime, formatMoney } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { AnimatedInt } from '../../components/ui/AnimatedMoney';

const ratingMeta: Record<
  BusinessAnalysisResponse['rating'],
  { label: string; tone: BadgeTone; ringColor: string }
> = {
  THRIVING: { label: 'Thriving', tone: 'emerald', ringColor: '#10b981' },
  STABLE: { label: 'Stable', tone: 'teal', ringColor: '#0d9488' },
  NEEDS_ATTENTION: { label: 'Needs Attention', tone: 'gold', ringColor: '#e2a93b' },
  AT_RISK: { label: 'At Risk', tone: 'danger', ringColor: '#d4493f' },
};

export function AnalysisPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<BusinessAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [gaugeReady, setGaugeReady] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setGaugeReady(false);
    try {
      setData(await api.getAnalysis());
    } catch (err) {
      toast.error('Could not run business analysis', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!data) return;
    const id = requestAnimationFrame(() => setGaugeReady(true));
    return () => cancelAnimationFrame(id);
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="card-surface h-44 animate-pulse bg-forest-50/50 dark:bg-[#102019]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card-surface h-28 animate-pulse bg-forest-50/50 dark:bg-[#102019]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const meta = ratingMeta[data.rating] ?? ratingMeta.STABLE;
  const circumference = 2 * Math.PI * 44;
  const dashOffset = gaugeReady ? circumference - (data.healthScore / 100) * circumference : circumference;
  const growing = data.revenueGrowthPct >= 0;

  return (
    <div className="space-y-6">
      {/* Executive AI Diagnosis Banner with bespoke emerald-gold backdrop */}
      <div className="animate-fade-up rounded-2xl bg-[#062e23] text-white p-6 shadow-soft relative overflow-hidden">
        <img
          src="/images/dashboard-banner.jpg"
          alt=""
          aria-hidden="true"
          className="animate-ken-burns absolute inset-0 w-full h-full object-cover opacity-80 pointer-events-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(95deg, rgba(4, 34, 25, 0.94) 0%, rgba(6, 46, 35, 0.78) 60%, rgba(6, 46, 35, 0.35) 100%)',
          }}
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-6">
          {/* Animated Health Score Gauge */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="relative w-28 h-28 flex items-center justify-center">
              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke={meta.ringColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black font-mono tabular-nums">
                  <AnimatedInt value={data.healthScore} />
                </span>
                <span className="text-[10px] uppercase tracking-wider text-forest-200/80">/ 100</span>
              </div>
            </div>
          </div>

          {/* Narrative Summary */}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 text-gold-200">
                  <BrainCircuit className="w-3.5 h-3.5" /> AI Business Advisor
                </span>
                <Badge tone={meta.tone}>{meta.label}</Badge>
                <span className="text-[11px] text-forest-200/75">
                  Updated {formatDateTime(data.generatedAt)}
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="bg-white/15 hover:bg-white/25 text-white border-white/20 dark:bg-white/15"
                onClick={load}
                loading={loading}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Refresh Analysis
              </Button>
            </div>

            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">{data.headline}</h2>
            <p className="text-xs sm:text-sm text-forest-100/90 leading-relaxed max-w-3xl">{data.summary}</p>
          </div>
        </div>
      </div>

      {/* 4 Key Performance Pillars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 animate-fade-up" style={{ animationDelay: '90ms' }}>
        <StatCard
          label="30-Day Revenue"
          value={formatMoney(data.revenueLast30Days, 'NGN')}
          sublabel={`${growing ? '+' : ''}${data.revenueGrowthPct}% vs prior 30d · ${data.salesCountLast30Days} sales`}
          icon={growing ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
          accent={growing ? 'forest' : 'danger'}
        />
        <StatCard
          label="30-Day Gross Profit"
          value={formatMoney(data.grossProfitLast30Days, 'NGN')}
          sublabel={`Gross margin: ${data.grossMarginPct}% · ${data.unitsSoldLast30Days} units sold`}
          icon={<Wallet className="w-5 h-5" />}
          accent="teal"
        />
        <StatCard
          label="Inventory & Expiry Risk"
          value={formatMoney(data.stockValue, 'NGN')}
          sublabel={
            data.expiringSkuCount > 0
              ? `${formatMoney(data.expiringStockValue, 'NGN')} at risk (${data.expiringSkuCount} expiring ≤1y)`
              : `${data.activeSkuCount} active SKUs · No expiry risk`
          }
          icon={<Boxes className="w-5 h-5" />}
          accent={data.expiringSkuCount > 0 ? 'gold' : 'forest'}
        />
        <StatCard
          label="Cash Collection Rate"
          value={`${data.collectionRatePct}%`}
          sublabel={`Credit owed: ${formatMoney(data.customerReceivables, 'NGN')} · Dealers: ${formatMoney(data.dealerPayables, 'NGN')}`}
          icon={<HandCoins className="w-5 h-5" />}
          accent={data.collectionRatePct >= 85 ? 'forest' : 'gold'}
        />
      </div>

      {/* Advice + Top Performers Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Actionable Business Advice */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#0d1e17] dark:text-white">
                Recommended Business Actions
              </h3>
              <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">
                Prioritized advice computed directly from your live sales, stock, expiry, and credit records
              </p>
            </div>
            <Badge tone="forest">{data.advice.length} insight(s)</Badge>
          </div>

          <div className="space-y-3">
            {data.advice.map((item, idx) => {
              const isHigh = item.priority === 'HIGH';
              const isMed = item.priority === 'MEDIUM';
              return (
                <div
                  key={idx}
                  style={{ animationDelay: `${140 + idx * 65}ms` }}
                  className={`card-surface animate-fade-up p-4 border-l-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                    isHigh
                      ? 'border-l-terracotta-500'
                      : isMed
                      ? 'border-l-gold-500'
                      : 'border-l-forest-600 dark:border-l-forest-400'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                        isHigh
                          ? 'bg-terracotta-100 text-terracotta-700 dark:bg-red-950/70 dark:text-red-300'
                          : isMed
                          ? 'bg-gold-100 text-gold-700 dark:bg-amber-950/70 dark:text-amber-300'
                          : 'bg-forest-100 text-forest-800 dark:bg-forest-900/70 dark:text-forest-300'
                      }`}
                    >
                      {isHigh ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : isMed ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <Lightbulb className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={isHigh ? 'danger' : isMed ? 'gold' : 'emerald'}>{item.priority}</Badge>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#647d72]">
                          {item.category}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#0d1e17] dark:text-white">{item.title}</h4>
                      <p className="text-xs text-[#4f675c] dark:text-[#9cb7ab] leading-relaxed">{item.detail}</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={isHigh ? 'primary' : 'secondary'}
                    className="shrink-0 self-start sm:self-center"
                    onClick={() => navigate(item.actionPath)}
                  >
                    {item.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Performing Products */}
        <div className="xl:col-span-5 card-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-[#e2ece7] dark:border-[#1a3128] bg-[#f7faf8] dark:bg-[#0a1612] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-gold-500" />
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0d1e17] dark:text-white">
                  Top Sellers (30 Days)
                </h3>
                <p className="text-[11px] text-[#5d7469] dark:text-[#8ba89c]">Ranked by net revenue in NGN</p>
              </div>
            </div>
          </div>

          {data.topProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#5d7469] dark:text-[#8ba89c]">
              Complete sales at the Sales Counter to see your highest-earning products here.
            </div>
          ) : (
            <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
              {data.topProducts.map((tp, idx) => (
                <div
                  key={tp.productId}
                  className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                    idx % 2 === 1 ? 'bg-[#f8fbf9] dark:bg-[#0a1612]/50' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-forest-100 dark:bg-forest-900/70 text-forest-800 dark:text-forest-300 font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0d1e17] dark:text-white truncate">{tp.productName}</p>
                      <p className="text-[11px] text-[#647d72] dark:text-[#86a497]">
                        {tp.unitsSold} unit(s) sold · Profit:{' '}
                        <span className="font-mono font-semibold text-forest-700 dark:text-emerald-400">
                          {formatMoney(tp.profit, 'NGN')}
                        </span>
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-extrabold font-mono tabular-nums text-[#0d1e17] dark:text-white shrink-0">
                    {formatMoney(tp.revenue, 'NGN')}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Privacy Guarantee Note */}
          <div className="px-5 py-3 bg-[#f4f8f6] dark:bg-[#091511] border-t border-[#e2ece7] dark:border-[#1a3128] text-[11px] text-[#5d7469] dark:text-[#8ba89c]">
            100% Private Analysis: Computed strictly inside your own business workspace—never shared across businesses or third-party servers.
          </div>
        </div>
      </div>
    </div>
  );
}
