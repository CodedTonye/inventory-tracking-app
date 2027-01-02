import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, SlidersHorizontal, FileDown } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { MovementResponse, MovementType, ProductResponse } from '../../types/api';
import { formatDateTime } from '../../utils/format';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, Pagination } from '../../components/ui/EmptyState';

const typeTone: Record<MovementType, BadgeTone> = {
  OPENING: 'forest',
  PURCHASE: 'emerald',
  SALE: 'teal',
  RETURN: 'gold',
  ADJUSTMENT: 'neutral',
  TRANSFER_IN: 'emerald',
  TRANSFER_OUT: 'danger',
};

export function StockLedgerPage() {
  const { isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();

  const [movements, setMovements] = useState<MovementResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [productId, setProductId] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjProdId, setAdjProdId] = useState('');
  const [adjDelta, setAdjDelta] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mv, prods] = await Promise.all([
        api.listMovements({
          productId: productId ? Number(productId) : undefined,
          type: (type || undefined) as MovementType | undefined,
          page,
          size: 20,
        }),
        api.listProducts({ page: 0, size: 100 }),
      ]);
      setMovements(mv.content);
      setTotalPages(mv.page.totalPages);
      setTotalElements(mv.page.totalElements);
      setProducts(prods.content);
    } catch (err) {
      toast.error('Failed to load stock ledger', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [productId, type, page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const prodName = (id: number) => {
    const p = products.find((x) => x.id === id);
    return p ? `${p.name} (${p.sku})` : `Product #${id}`;
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.adjustStock({
        productId: Number(adjProdId),
        delta: Number(adjDelta),
        reason: adjReason,
      });
      toast.success('Adjustment recorded', 'Stock movement appended to ledger.');
      setAdjustOpen(false);
      setAdjProdId('');
      setAdjDelta('');
      setAdjReason('');
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Adjustment failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    try {
      await api.exportMovementsPdf({
        productId: productId ? Number(productId) : undefined,
        type: (type || undefined) as MovementType | undefined,
      });
      toast.success('Export ready', 'Downloaded branded stock-ledger.pdf');
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3 w-full sm:w-auto">
          <div className="w-full sm:w-56">
            <Select
              label="Filter by Product"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </Select>
          </div>
          <div className="w-full sm:w-44">
            <Select
              label="Movement Type"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Types</option>
              {(['OPENING', 'PURCHASE', 'SALE', 'RETURN', 'ADJUSTMENT'] as MovementType[]).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {isManagerUp && (
          <div className="flex items-center gap-2">
            <Button variant="gold" onClick={handleExport} icon={<FileDown className="w-4 h-4" />}>
              Export PDF
            </Button>
            <Button onClick={() => setAdjustOpen(true)} icon={<SlidersHorizontal className="w-4 h-4" />}>
              Manual Adjustment
            </Button>
          </div>
        )}
      </div>

      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#647d72]">Loading stock ledger...</div>
        ) : movements.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight className="w-6 h-6" />}
            title="No stock movements found"
            description="Every opening balance, sale, purchase receipt, return, and manual adjustment appears here."
          />
        ) : (
          <>
            {/* Mobile Stock Movement Cards (< md) */}
            <div className="md:hidden divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
              {movements.map((m) => (
                <div key={m.id} className="p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#102019] dark:text-white leading-snug">{prodName(m.productId)}</p>
                    <span
                      className={`font-mono text-sm font-extrabold tabular-nums shrink-0 ${
                        m.quantityChange > 0
                          ? 'text-forest-700 dark:text-emerald-400'
                          : 'text-terracotta-600 dark:text-red-400'
                      }`}
                    >
                      {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={typeTone[m.type]}>{m.type}</Badge>
                      <span className="font-mono text-[#647d72]">Bal: {m.quantityAfter}</span>
                    </div>
                    <span className="text-[11px] text-[#647d72]">{formatDateTime(m.createdAt)}</span>
                  </div>
                  {(m.reason || m.referenceType) && (
                    <p className="text-xs text-[#4f675c] dark:text-[#9cb7ab]">
                      {m.referenceType ? `${m.referenceType}${m.referenceId ? ` #${m.referenceId}` : ''}` : ''}
                      {m.referenceType && m.reason ? ' · ' : ''}
                      {m.reason || ''}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Ledger Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e2ece7] dark:border-[#1a3128] bg-[#f7faf8] dark:bg-[#0a1612] text-[11px] font-bold uppercase tracking-wider text-[#5a7267] dark:text-[#86a497]">
                    <th className="py-3.5 px-5">When</th>
                    <th className="py-3.5 px-4">Product</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4 text-right">Change</th>
                    <th className="py-3.5 px-4 text-right">Balance After</th>
                    <th className="py-3.5 px-4">Reference</th>
                    <th className="py-3.5 px-5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] text-sm">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-forest-50/40 dark:hover:bg-forest-950/30">
                      <td className="py-3 px-5 text-xs text-[#5d7469] dark:text-[#8ba89c] whitespace-nowrap">
                        {formatDateTime(m.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#102019] dark:text-white">{prodName(m.productId)}</td>
                      <td className="py-3 px-4">
                        <Badge tone={typeTone[m.type]}>{m.type}</Badge>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                          m.quantityChange > 0
                            ? 'text-forest-700 dark:text-emerald-400'
                            : 'text-terracotta-600 dark:text-red-400'
                        }`}
                      >
                        {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#102019] dark:text-white">
                        {m.quantityAfter}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-[#647d72] dark:text-[#86a497]">
                        {m.referenceType ? `${m.referenceType}${m.referenceId ? ` #${m.referenceId}` : ''}` : '—'}
                      </td>
                      <td className="py-3 px-5 text-xs text-[#4f675c] dark:text-[#9cb7ab] max-w-xs truncate">
                        {m.reason || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={totalPages} totalElements={totalElements} onChange={setPage} />
          </>
        )}
      </div>

      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Manual Stock Adjustment">
        <form onSubmit={handleAdjust} className="space-y-4">
          <Select label="Product *" value={adjProdId} onChange={(e) => setAdjProdId(e.target.value)} required>
            <option value="">Choose a product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku}) — {p.quantityOnHand} {p.unit} on hand
              </option>
            ))}
          </Select>
          <Input
            label="Signed Quantity Delta *"
            type="number"
            placeholder="-5 or +10"
            value={adjDelta}
            onChange={(e) => setAdjDelta(e.target.value)}
            required
          />
          <Input
            label="Reason *"
            placeholder="e.g. Damaged units, stocktake variance"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
