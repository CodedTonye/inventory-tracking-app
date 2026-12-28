import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp,
  Wallet,
  AlertTriangle,
  PackageX,
  CreditCard,
  HandCoins,
  ClipboardList,
  ShoppingBag,
  Truck,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  CalendarClock,
  ScanLine,
  BrainCircuit,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardResponse, MovementResponse, ProductResponse } from '../../types/api';
import { formatDateTime, formatMoney } from '../../utils/format';
import { StatCard } from '../../components/ui/StatCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { AnimatedMoney } from '../../components/ui/AnimatedMoney';

export function DashboardPage() {
  const { settings, isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const currency = settings?.currency ?? 'NGN';

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [lowStock, setLowStock] = useState<ProductResponse[]>([]);
  const [expiring, setExpiring] = useState<ProductResponse[]>([]);
  const [movements, setMovements] = useState<MovementResponse[]>([]);
  const [productNames, setProductNames] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [creatingTaskId, setCreatingTaskId] = useState<number | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [d, low, exp, mv, prods] = await Promise.all([
        api.getDashboard(),
        api.listLowStock(),
        api.listExpiringProducts(),
        api.listMovements({ page: 0, size: 6 }),
        api.listProducts({ page: 0, size: 100 }),
      ]);
      setDashboard(d);
      setLowStock(low);
      setExpiring(exp);
      setMovements(mv.content);
      const map: Record<number, string> = {};
      prods.content.forEach((p) => {
        map[p.id] = p.name;
      });
      setProductNames(map);
    } catch (err) {
      toast.error('Failed to load dashboard', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickOrderTask = async (product: ProductResponse) => {
    setCreatingTaskId(product.id);
    try {
      const task = await api.createOrderTaskFromProduct(product.id);
      toast.success('Order task created', `"${task.title}" added to Tasks.`);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Could not create task', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingTaskId(null);
    }
  };

  if (loading && !dashboard) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card-surface h-28 animate-pulse bg-forest-50/50 dark:bg-[#102019]" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Row 1: 60/40 Blended Bento Top Row (Executive Valuation Hero + 1-Year Expiry Radar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 7 cols: Deep Forest Executive Hero with bespoke emerald-gold geometric backdrop */}
        <div className="lg:col-span-7 animate-fade-up rounded-2xl bg-[#062e23] text-white p-5 shadow-soft relative overflow-hidden flex flex-col justify-between gap-3">
          <img
            src="/images/dashboard-banner.jpg"
            alt=""
            aria-hidden="true"
            className="animate-ken-burns absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(95deg, rgba(4, 34, 25, 0.93) 0%, rgba(6, 46, 35, 0.74) 58%, rgba(6, 46, 35, 0.25) 100%)',
            }}
          />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-forest-200/85">
              {settings?.name ?? 'Business Overview'} · Alert Threshold {settings?.defaultLowStockPct ?? 40}%
            </p>
            <IconTooltip label="Refresh" position="bottom">
              <button
                type="button"
                onClick={load}
                aria-label="Refresh"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </IconTooltip>
          </div>

          <div className="relative z-10">
            <p className="text-xs text-forest-100/80">Total Inventory Valuation (at cost)</p>
            <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums tracking-tight mt-0.5 text-white">
              <AnimatedMoney amount={dashboard?.stockValue} currency={currency} />
            </p>
            <p className="text-xs text-forest-100/85 mt-1">
              {dashboard && dashboard.outOfStockProducts > 0
                ? `${dashboard.outOfStockProducts} item(s) out of stock · ${dashboard.expiringProducts} expiring within 1 year`
                : dashboard && dashboard.lowStockProducts > 0
                ? `${dashboard.lowStockProducts} item(s) below ${settings?.defaultLowStockPct ?? 40}% threshold · ${dashboard.expiringProducts} expiring ≤1y`
                : 'All stock levels look healthy today'}
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
            <Button
              size="sm"
              variant="gold"
              className="shimmer-cta"
              onClick={() => navigate('/sales')}
              icon={<ShoppingBag className="w-3.5 h-3.5" />}
            >
              Sales Counter
            </Button>
            {isManagerUp && (
              <Button
                size="sm"
                variant="secondary"
                className="bg-white/15 hover:bg-white/25 text-white border-white/20 dark:bg-white/15"
                onClick={() => navigate('/analysis')}
                icon={<BrainCircuit className="w-3.5 h-3.5" />}
              >
                AI Analysis
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="bg-white/10 hover:bg-white/20 text-white border-white/15 dark:bg-white/10"
              onClick={() => navigate('/purchases')}
              icon={<Truck className="w-3.5 h-3.5" />}
            >
              {isManagerUp ? 'Purchases' : 'Receive Stock'}
            </Button>
          </div>
        </div>

        {/* Right 5 cols: Dedicated 1-Year Expiry Radar Bento Tile */}
        <div
          className="lg:col-span-5 animate-fade-up card-surface p-4 flex flex-col justify-between gap-3"
          style={{ animationDelay: '70ms' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-gold-100 dark:bg-amber-950/70 text-gold-700 dark:text-amber-300">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0d1e17] dark:text-white">
                  1-Year Expiry Radar
                </h3>
                <p className="text-[11px] text-[#5d7469] dark:text-[#8ba89c]">Closest items needing attention</p>
              </div>
            </div>
            <Badge tone={expiring.length > 0 ? 'gold' : 'emerald'}>
              {expiring.length} Active
            </Badge>
          </div>

          {expiring.length === 0 ? (
            <div className="py-4 px-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] text-center text-xs text-[#5d7469] dark:text-[#8ba89c]">
              No products expiring within the next 1 year.
            </div>
          ) : (
            <div className="space-y-2">
              {expiring.slice(0, 2).map((p) => {
                const days = p.daysUntilExpiry ?? 0;
                const progress = p.expired ? 100 : Math.max(10, Math.min(100, Math.round(((365 - days) / 365) * 100)));
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate('/products?filter=expiring')}
                    className="w-full text-left p-2.5 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] border border-[#e0ebe5] dark:border-[#1b332a] hover:border-gold-400 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0d1e17] dark:text-white truncate">{p.name}</span>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          p.expired ? 'text-terracotta-600 dark:text-red-400' : 'text-gold-700 dark:text-amber-300'
                        }`}
                      >
                        {p.expired ? 'Expired' : `${days}d left`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[#dce7e1] dark:bg-[#193027] overflow-hidden">
                      <div
                        className={`h-full rounded-full animate-bar-grow ${p.expired ? 'bg-terracotta-500' : 'bg-gold-500'}`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-[#e2ece7] dark:border-[#1a3128] text-xs">
            <button
              type="button"
              onClick={() => navigate('/products?filter=expiring')}
              className="font-bold text-forest-700 dark:text-forest-300 hover:underline"
            >
              Inspect expiring items →
            </button>
            {isManagerUp && (
              <button
                type="button"
                onClick={() => navigate('/products?scan=1')}
                className="inline-flex items-center gap-1 font-bold text-gold-700 dark:text-amber-300 hover:underline"
              >
                <ScanLine className="w-3.5 h-3.5" /> Scan Label
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Compact 4-Column Primary KPI Strip (Option 3 Left Accent Stripes) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 animate-fade-up" style={{ animationDelay: '130ms' }}>
        <StatCard
          compact
          label="Sales Today"
          value={formatMoney(dashboard?.salesToday, currency)}
          sublabel="Completed counter sales"
          icon={<TrendingUp className="w-4 h-4" />}
          accent="forest"
          onClick={() => navigate('/sales')}
        />
        <StatCard
          compact
          label="Sales This Month"
          value={formatMoney(dashboard?.salesThisMonth, currency)}
          sublabel="Month-to-date net revenue"
          icon={<Wallet className="w-4 h-4" />}
          accent="teal"
          onClick={() => navigate(isManagerUp ? '/reports' : '/sales')}
        />
        <StatCard
          compact
          label="Low / Out of Stock"
          value={`${dashboard?.lowStockProducts ?? 0} / ${dashboard?.outOfStockProducts ?? 0}`}
          sublabel={`At or below ${settings?.defaultLowStockPct ?? 40}% threshold`}
          icon={dashboard && dashboard.outOfStockProducts > 0 ? <PackageX className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          accent={dashboard && dashboard.outOfStockProducts > 0 ? 'danger' : 'gold'}
          onClick={() => navigate('/products?filter=low')}
        />
        <StatCard
          compact
          label="Expiring (≤ 1 yr)"
          value={dashboard?.expiringProducts ?? 0}
          sublabel={dashboard && dashboard.expiringProducts > 0 ? 'Within 1-year alert window' : 'All expiry dates fresh'}
          icon={<CalendarClock className="w-4 h-4" />}
          accent={dashboard && dashboard.expiringProducts > 0 ? 'gold' : 'forest'}
          onClick={() => navigate('/products?filter=expiring')}
        />
      </div>

      {/* Row 3: Slim 3-Column Balances & Tasks Strip (fits neatly in single viewport) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 animate-fade-up" style={{ animationDelay: '190ms' }}>
        <button
          type="button"
          onClick={() => navigate('/dealers')}
          className="card-surface px-4 py-3 flex items-center justify-between gap-3 hover:border-forest-500/70 transition-colors text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-gold-100 dark:bg-amber-950/60 text-gold-700 dark:text-amber-300 shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#526a60] dark:text-[#86a497]">Owed to Dealers</p>
              <p className="text-base font-extrabold font-mono tabular-nums text-[#0d1e17] dark:text-white truncate">
                {formatMoney(dashboard?.owedToDealers, currency)}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-forest-700 dark:text-forest-300 shrink-0">View →</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales')}
          className="card-surface px-4 py-3 flex items-center justify-between gap-3 hover:border-forest-500/70 transition-colors text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 shrink-0">
              <HandCoins className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#526a60] dark:text-[#86a497]">Customer Credit</p>
              <p className="text-base font-extrabold font-mono tabular-nums text-[#0d1e17] dark:text-white truncate">
                {formatMoney(dashboard?.owedByCustomers, currency)}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-forest-700 dark:text-forest-300 shrink-0">Collect →</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/tasks')}
          className="card-surface px-4 py-3 flex items-center justify-between gap-3 hover:border-forest-500/70 transition-colors text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-forest-100 dark:bg-forest-900/70 text-forest-800 dark:text-forest-300 shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#526a60] dark:text-[#86a497]">Open Tasks</p>
              <p className="text-base font-extrabold font-mono tabular-nums text-[#0d1e17] dark:text-white truncate">
                {dashboard?.openTasks ?? 0}{' '}
                <span className="font-sans text-xs font-medium text-[#5d7469] dark:text-[#8ba89c]">
                  {dashboard && dashboard.overdueTasks > 0 ? `(${dashboard.overdueTasks} overdue)` : 'on track'}
                </span>
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-forest-700 dark:text-forest-300 shrink-0">Tasks →</span>
        </button>
      </div>

      {/* Row 4: Collapsible Dropdown Bar for Remaining Details (Keeps default Dashboard 1-screen, no scroll!) */}
      <div className="card-surface overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsOpen((prev) => !prev)}
          aria-expanded={detailsOpen}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 bg-[#f7faf8] dark:bg-[#0a1612] hover:bg-forest-50/70 dark:hover:bg-forest-950/50 transition-colors text-left"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0d1e17] dark:text-white">
              More Details: Low-Stock Watchlist &amp; Recent Ledger Activity
            </span>
            <Badge tone={lowStock.length > 0 ? 'gold' : 'emerald'}>{lowStock.length} low stock</Badge>
            <Badge tone="neutral">{movements.length} recent movements</Badge>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-forest-700 dark:text-forest-300 shrink-0">
            {detailsOpen ? 'Hide Details' : 'Show Details'}
            {detailsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {detailsOpen && (
          <div className="p-4 sm:p-5 border-t border-[#e2ece7] dark:border-[#1a3128] grid grid-cols-1 xl:grid-cols-12 gap-5 animate-scale-in">
            {/* Low-Stock Watchlist */}
            <div className="xl:col-span-7 rounded-xl border border-[#e2ece7] dark:border-[#1a3128] overflow-hidden">
              <div className="px-4 py-3 bg-[#f7faf8] dark:bg-[#0a1612] border-b border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0d1e17] dark:text-white">
                  Low-Stock Watchlist
                </h3>
                <Button size="sm" variant="ghost" onClick={() => navigate('/products')}>
                  View Catalog
                </Button>
              </div>
              {lowStock.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5d7469] dark:text-[#8ba89c]">
                  No products are below their reorder threshold.
                </div>
              ) : (
                <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
                  {lowStock.slice(0, 6).map((p, idx) => {
                    const pct =
                      p.referenceLevel > 0 ? Math.min(100, Math.round((p.quantityOnHand / p.referenceLevel) * 100)) : 0;
                    const isOut = p.quantityOnHand === 0;
                    return (
                      <div
                        key={p.id}
                        className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          idx % 2 === 1 ? 'bg-[#f8fbf9] dark:bg-[#0a1612]/60' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold text-[#0d1e17] dark:text-white truncate">{p.name}</p>
                            <Badge tone={isOut ? 'danger' : 'gold'}>{isOut ? 'Out' : 'Low'}</Badge>
                          </div>
                          <div className="flex items-center gap-2.5 mt-1">
                            <span className="text-[11px] font-mono text-[#627a6f] dark:text-[#8aa89b]">{p.sku}</span>
                            <div className="flex-1 max-w-[140px] h-1.5 rounded-full bg-[#e4eee9] dark:bg-[#162b23] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isOut ? 'bg-terracotta-500' : 'bg-gold-500'}`}
                                style={{ width: `${Math.max(pct, isOut ? 4 : 8)}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold tabular-nums text-[#344d42] dark:text-[#c5dcd1]">
                              {p.quantityOnHand}/{p.referenceLevel} {p.unit}
                            </span>
                          </div>
                        </div>
                        {isManagerUp && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={creatingTaskId === p.id}
                            onClick={() => handleQuickOrderTask(p)}
                          >
                            Order Task
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Stock Ledger Activity */}
            <div className="xl:col-span-5 rounded-xl border border-[#e2ece7] dark:border-[#1a3128] overflow-hidden">
              <div className="px-4 py-3 bg-[#f7faf8] dark:bg-[#0a1612] border-b border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0d1e17] dark:text-white">
                  Recent Stock Movements
                </h3>
                <Button size="sm" variant="ghost" onClick={() => navigate('/stock')}>
                  Full Ledger
                </Button>
              </div>
              <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
                {movements.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#5d7469] dark:text-[#8ba89c]">
                    No stock movements recorded yet.
                  </div>
                ) : (
                  movements.map((m, idx) => {
                    const positive = m.quantityChange > 0;
                    return (
                      <div
                        key={m.id}
                        className={`px-4 py-2.5 flex items-center justify-between gap-2.5 ${
                          idx % 2 === 1 ? 'bg-[#f8fbf9] dark:bg-[#0a1612]/60' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              positive
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-terracotta-50 text-terracotta-600 dark:bg-red-950/60 dark:text-red-300'
                            }`}
                          >
                            {positive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0d1e17] dark:text-white truncate">
                              {productNames[m.productId] ?? `Product #${m.productId}`}
                            </p>
                            <p className="text-[11px] text-[#647d72] dark:text-[#86a497] truncate">
                              {m.type} · {m.reason || formatDateTime(m.createdAt)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-xs font-extrabold font-mono tabular-nums ${
                              positive ? 'text-forest-700 dark:text-emerald-400' : 'text-terracotta-600 dark:text-red-400'
                            }`}
                          >
                            {positive ? `+${m.quantityChange}` : m.quantityChange}
                          </p>
                          <p className="text-[10px] text-[#6d857a] tabular-nums">Bal: {m.quantityAfter}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
