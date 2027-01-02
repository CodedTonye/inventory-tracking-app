import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, FileDown, TrendingUp, DollarSign, Percent, Layers, RefreshCw } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { SalesReportResponse } from '../../types/api';
import { formatMoney } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { StatCard } from '../../components/ui/StatCard';

export function ReportsPage() {
  const { settings } = useAuth();
  const toast = useToast();
  const currency = settings?.currency ?? 'NGN';

  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [report, setReport] = useState<SalesReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'inv' | 'mv' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const from = fromDate ? `${fromDate}T00:00:00Z` : undefined;
      const to = toDate ? `${toDate}T00:00:00Z` : undefined;
      setReport(await api.salesReport({ from, to }));
    } catch (err) {
      toast.error('Could not generate report', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExportInventory = async () => {
    setExporting('inv');
    try {
      await api.exportInventoryPdf();
      toast.success('Downloaded inventory-report.pdf', `Branded report for ${settings?.name ?? 'your business'}`);
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setExporting(null);
    }
  };

  const handleExportMovements = async () => {
    setExporting('mv');
    try {
      await api.exportMovementsPdf({
        from: fromDate ? `${fromDate}T00:00:00Z` : undefined,
        to: toDate ? `${toDate}T00:00:00Z` : undefined,
      });
      toast.success('Downloaded stock-ledger.pdf', `Branded ledger for ${settings?.name ?? 'your business'}`);
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setExporting(null);
    }
  };

  const cogsShare =
    report && report.netRevenue > 0 ? Math.min(100, Math.round((report.costOfGoodsSold / report.netRevenue) * 100)) : 0;
  const profitShare = Math.max(0, 100 - cogsShare);
  const collectedShare =
    report && report.netRevenue > 0 ? Math.min(100, Math.round((report.collectedAmount / report.netRevenue) * 100)) : 100;

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <div className="card-surface p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Input label="From (UTC)" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input label="To (exclusive, UTC)" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <Button onClick={load} loading={loading} icon={<RefreshCw className="w-4 h-4" />}>
            Run Report
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="gold"
            loading={exporting === 'inv'}
            onClick={handleExportInventory}
            icon={<FileDown className="w-4 h-4" />}
          >
            Export Inventory PDF
          </Button>
          <Button
            variant="secondary"
            loading={exporting === 'mv'}
            onClick={handleExportMovements}
            icon={<FileDown className="w-4 h-4" />}
          >
            Export Stock Ledger PDF
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Net Revenue"
          value={formatMoney(report?.netRevenue, currency)}
          sublabel={`${report?.saleCount ?? 0} completed sales · ${report?.itemsSold ?? 0} units`}
          icon={<DollarSign className="w-5 h-5" />}
          accent="forest"
        />
        <StatCard
          label="Cost of Goods Sold"
          value={formatMoney(report?.costOfGoodsSold, currency)}
          sublabel="Using historical unit-cost snapshots"
          icon={<Layers className="w-5 h-5" />}
          accent="gold"
        />
        <StatCard
          label="Gross Profit"
          value={formatMoney(report?.grossProfit, currency)}
          sublabel={`Discounts: ${formatMoney(report?.discounts, currency)}`}
          icon={<TrendingUp className="w-5 h-5" />}
          accent="teal"
        />
        <StatCard
          label="Gross Margin"
          value={`${report?.grossMarginPct ?? 0}%`}
          sublabel={`Refunded: ${formatMoney(report?.refundedAmount, currency)}`}
          icon={<Percent className="w-5 h-5" />}
          accent="forest"
        />
      </div>

      {/* Visual Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#102019] dark:text-white">Revenue Composition</h3>
              <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">
                Cost of Goods Sold vs Gross Profit share of Net Revenue
              </p>
            </div>
            <BarChart3 className="w-5 h-5 text-forest-600 dark:text-forest-400" />
          </div>

          <div className="h-5 rounded-full overflow-hidden flex bg-[#e4eee9] dark:bg-[#172e25]">
            <div
              className="bg-gold-500 transition-all duration-500"
              style={{ width: `${cogsShare}%` }}
              title={`Cost of Goods Sold: ${cogsShare}%`}
            />
            <div
              className="bg-forest-600 dark:bg-forest-400 transition-all duration-500"
              style={{ width: `${profitShare}%` }}
              title={`Gross Profit: ${profitShare}%`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <div className="p-3.5 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <span className="w-3 h-3 rounded-full bg-gold-500 shrink-0" /> Cost of Goods Sold ({cogsShare}%)
              </span>
              <span className="font-mono font-bold">{formatMoney(report?.costOfGoodsSold, currency)}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <span className="w-3 h-3 rounded-full bg-forest-600 dark:bg-forest-400" /> Profit ({profitShare}%)
              </span>
              <span className="font-mono font-bold text-forest-700 dark:text-emerald-400">
                {formatMoney(report?.grossProfit, currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="card-surface p-6 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#102019] dark:text-white">Cash Collection Health</h3>
            <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">Collected cash vs outstanding customer credit</p>
          </div>

          <div className="h-5 rounded-full overflow-hidden flex bg-[#e4eee9] dark:bg-[#172e25]">
            <div
              className="bg-forest-700 dark:bg-emerald-500 transition-all duration-500"
              style={{ width: `${collectedShare}%` }}
            />
            <div
              className="bg-terracotta-500 transition-all duration-500"
              style={{ width: `${100 - collectedShare}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <div className="p-3.5 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <span className="w-3 h-3 rounded-full bg-forest-700 dark:bg-emerald-500" /> Collected ({collectedShare}%)
              </span>
              <span className="font-mono font-bold text-forest-700 dark:text-emerald-400">
                {formatMoney(report?.collectedAmount, currency)}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <span className="w-3 h-3 rounded-full bg-terracotta-500" /> Outstanding
              </span>
              <span className="font-mono font-bold text-terracotta-600 dark:text-red-400">
                {formatMoney(report?.outstandingAmount, currency)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
