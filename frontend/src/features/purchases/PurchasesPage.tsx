import React, { useCallback, useEffect, useState } from 'react';
import { Truck, Plus, PackageCheck, Send, CreditCard, Ban, CheckSquare, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  DealerResponse,
  PaymentMethod,
  ProductResponse,
  PurchaseResponse,
  PurchaseStatus,
  PurchaseSummary,
  ReceivablePurchaseResponse,
} from '../../types/api';
import { formatDate, formatMoney } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, Pagination } from '../../components/ui/EmptyState';

const statusTone: Record<PurchaseStatus, BadgeTone> = {
  DRAFT: 'neutral',
  ORDERED: 'teal',
  PARTIALLY_RECEIVED: 'gold',
  RECEIVED: 'emerald',
  CANCELLED: 'danger',
};

export function PurchasesPage() {
  const { settings, isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();
  const currency = settings?.currency ?? 'NGN';

  // Manager state
  const [purchases, setPurchases] = useState<PurchaseSummary[]>([]);
  const [dealers, setDealers] = useState<DealerResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [dealerFilter, setDealerFilter] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  // Staff receivable state
  const [receivables, setReceivables] = useState<ReceivablePurchaseResponse[]>([]);
  const [loading, setLoading] = useState(true);

  // Create PO modal
  const [createOpen, setCreateOpen] = useState(false);
  const [poDealerId, setPoDealerId] = useState('');
  const [poRefNo, setPoRefNo] = useState('');
  const [poLines, setPoLines] = useState<{ productId: string; quantity: string; unitCost: string }[]>([
    { productId: '', quantity: '10', unitCost: '' },
  ]);
  const [saving, setSaving] = useState(false);

  // Detail / Receive modal
  const [selectedPo, setSelectedPo] = useState<PurchaseResponse | null>(null);
  const [staffReceivePo, setStaffReceivePo] = useState<ReceivablePurchaseResponse | null>(null);
  const [receiveQtys, setReceiveQtys] = useState<Record<number, number>>({});
  const [subMode, setSubMode] = useState<'none' | 'receive' | 'pay'>('none');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('TRANSFER');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (!isManagerUp) {
        const list = await api.listReceivablePurchases();
        setReceivables(list);
      } else {
        const [poRes, dRes, pRes] = await Promise.all([
          api.listPurchases({
            status: (statusFilter || undefined) as PurchaseStatus | undefined,
            dealerId: dealerFilter ? Number(dealerFilter) : undefined,
            page,
            size: 20,
          }),
          api.listDealers(),
          api.listProducts({ page: 0, size: 100 }),
        ]);
        setPurchases(poRes.content);
        setTotalPages(poRes.page.totalPages);
        setTotalElements(poRes.page.totalElements);
        setDealers(dRes);
        setProducts(pRes.content);
      }
    } catch (err) {
      toast.error('Failed to load purchases', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [isManagerUp, statusFilter, dealerFilter, page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openPoDetail = async (id: number) => {
    try {
      const full = await api.getPurchase(id);
      setSelectedPo(full);
      setSubMode('none');
      setPayAmount(String(full.balance));
      const initial: Record<number, number> = {};
      full.items.forEach((i) => {
        initial[i.id] = Math.max(0, i.qtyOrdered - i.qtyReceived);
      });
      setReceiveQtys(initial);
    } catch (err) {
      toast.error('Could not open purchase', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await api.createPurchase({
        dealerId: Number(poDealerId),
        refNo: poRefNo.trim() || undefined,
        items: poLines.map((l) => ({
          productId: Number(l.productId),
          quantity: Number(l.quantity),
          unitCost: l.unitCost !== '' ? Number(l.unitCost) : null,
        })),
      });
      toast.success('Draft PO created', `${created.refNo || `PO #${created.id}`} saved.`);
      setCreateOpen(false);
      setPoDealerId('');
      setPoRefNo('');
      setPoLines([{ productId: '', quantity: '10', unitCost: '' }]);
      await load();
    } catch (err) {
      toast.error('Could not create PO', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const runPoAction = async (fn: () => Promise<PurchaseResponse>, successTitle: string) => {
    setSaving(true);
    try {
      const updated = await fn();
      setSelectedPo(updated);
      setSubMode('none');
      toast.success(successTitle);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleReceiveSubmit = async (e: React.FormEvent, poId: number, closeStaff?: boolean) => {
    e.preventDefault();
    const lines = Object.entries(receiveQtys)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => ({ itemId: Number(itemId), quantity }));
    if (lines.length === 0) {
      toast.warning('Enter quantities', 'Specify at least 1 received unit.');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.receivePurchase(poId, { lines });
      toast.success('Stock received', `Order status is now ${updated.status}.`);
      if (closeStaff) {
        setStaffReceivePo(null);
      } else {
        setSelectedPo(updated);
        setSubMode('none');
      }
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Receive failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  // Staff Receiving Dock view
  if (!isManagerUp) {
    return (
      <div className="space-y-5">
        <div className="p-4 rounded-2xl bg-forest-50 dark:bg-forest-950/60 border border-forest-200 dark:border-forest-800 text-xs text-forest-900 dark:text-forest-200">
          <strong>Staff Receiving Dock:</strong> Open supplier deliveries waiting to be checked in. Supplier pricing and
          payment details are hidden for staff accounts.
        </div>

        {loading ? (
          <div className="card-surface p-12 text-center text-sm text-[#647d72]">Loading incoming orders...</div>
        ) : receivables.length === 0 ? (
          <div className="card-surface">
            <EmptyState
              icon={<Truck className="w-6 h-6" />}
              title="No deliveries waiting"
              description="All placed purchase orders have been fully received."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {receivables.map((po) => (
              <div key={po.id} className="card-surface p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#102019] dark:text-white">
                        {po.refNo || `PO #${po.id}`} · {po.dealerName}
                      </p>
                      <p className="text-xs text-[#647d72]">Ordered {formatDate(po.orderDate)}</p>
                    </div>
                    <Badge tone={statusTone[po.status]}>{po.status}</Badge>
                  </div>
                  <div className="mt-4 space-y-2">
                    {po.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]"
                      >
                        <span className="font-semibold text-[#102019] dark:text-white">{item.productName}</span>
                        <span className="font-mono text-forest-700 dark:text-forest-300 font-bold">
                          {item.qtyRemaining} remaining ({item.qtyReceived}/{item.qtyOrdered})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <Button
                  icon={<PackageCheck className="w-4 h-4" />}
                  onClick={() => {
                    const init: Record<number, number> = {};
                    po.items.forEach((i) => {
                      init[i.id] = i.qtyRemaining;
                    });
                    setReceiveQtys(init);
                    setStaffReceivePo(po);
                  }}
                >
                  Check In Delivery
                </Button>
              </div>
            ))}
          </div>
        )}

        <Modal
          open={Boolean(staffReceivePo)}
          onClose={() => setStaffReceivePo(null)}
          title={`Receive ${staffReceivePo?.refNo || `PO #${staffReceivePo?.id}`}`}
          subtitle={staffReceivePo?.dealerName}
        >
          {staffReceivePo && (
            <form onSubmit={(e) => handleReceiveSubmit(e, staffReceivePo.id, true)} className="space-y-4">
              {staffReceivePo.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-[#102019] dark:text-white">{item.productName}</p>
                    <p className="text-xs text-[#647d72]">Remaining expected: {item.qtyRemaining}</p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={item.qtyRemaining}
                    disabled={item.qtyRemaining <= 0}
                    value={receiveQtys[item.id] ?? 0}
                    onChange={(e) => setReceiveQtys((p) => ({ ...p, [item.id]: Number(e.target.value) }))}
                    className="w-24 h-9 px-3 text-right font-mono rounded-xl border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#091511]"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
                <Button type="button" variant="outline" onClick={() => setStaffReceivePo(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Confirm Receipt
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  // Manager / Owner full Purchase Orders view
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Statuses</option>
              {(['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'] as PurchaseStatus[]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-52">
            <Select
              label="Dealer"
              value={dealerFilter}
              onChange={(e) => {
                setDealerFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Dealers</option>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <Button onClick={() => setCreateOpen(true)} icon={<Plus className="w-4 h-4" />}>
          New Purchase Order
        </Button>
      </div>

      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#647d72]">Loading purchase orders...</div>
        ) : purchases.length === 0 ? (
          <EmptyState
            icon={<Truck className="w-6 h-6" />}
            title="No purchase orders"
            description="Create a draft order to restock products from your dealers."
            action={<Button onClick={() => setCreateOpen(true)}>Create Purchase Order</Button>}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e2ece7] dark:border-[#1a3128] bg-[#f7faf8] dark:bg-[#0a1612] text-[11px] font-bold uppercase tracking-wider text-[#5a7267] dark:text-[#86a497]">
                    <th className="py-3.5 px-5">Ref / ID</th>
                    <th className="py-3.5 px-4">Dealer</th>
                    <th className="py-3.5 px-4">Order Date</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-right">Balance</th>
                    <th className="py-3.5 px-5 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] text-sm">
                  {purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-forest-50/40 dark:hover:bg-forest-950/30">
                      <td className="py-3.5 px-5 font-mono font-bold text-forest-800 dark:text-forest-300">
                        {p.refNo || `PO #${p.id}`}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#102019] dark:text-white">{p.dealerName}</td>
                      <td className="py-3.5 px-4 text-xs text-[#5d7469] dark:text-[#8ba89c]">{formatDate(p.orderDate)}</td>
                      <td className="py-3.5 px-4">
                        <Badge tone={statusTone[p.status]}>{p.status}</Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums">
                        {formatMoney(p.total, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {p.balance > 0 && p.status !== 'DRAFT' && p.status !== 'CANCELLED' ? (
                          <span className="font-bold text-gold-700 dark:text-amber-300">
                            {formatMoney(p.balance, currency)}
                          </span>
                        ) : (
                          <span className="text-[#7c9489]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <Button size="sm" variant="outline" onClick={() => openPoDetail(p.id)}>
                          Open
                        </Button>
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

      {/* Create PO Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order (Draft)" size="lg">
        <form onSubmit={handleCreatePo} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Dealer *" value={poDealerId} onChange={(e) => setPoDealerId(e.target.value)} required>
              <option value="">Select dealer...</option>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Input label="Reference No." placeholder="PO-2026-050" value={poRefNo} onChange={(e) => setPoRefNo(e.target.value)} />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">Order Lines *</label>
              <Button
                size="sm"
                type="button"
                variant="secondary"
                onClick={() => setPoLines((l) => [...l, { productId: '', quantity: '10', unitCost: '' }])}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Line
              </Button>
            </div>
            {poLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <Select
                    value={line.productId}
                    onChange={(e) =>
                      setPoLines((prev) => prev.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))
                    }
                    required
                  >
                    <option value="">Product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2">
                  <Input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={line.quantity}
                    onChange={(e) =>
                      setPoLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))
                    }
                    required
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Unit cost"
                    value={line.unitCost}
                    onChange={(e) =>
                      setPoLines((prev) => prev.map((x, i) => (i === idx ? { ...x, unitCost: e.target.value } : x)))
                    }
                  />
                </div>
                <div className="col-span-1 flex justify-end">
                  {poLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-[#7c9489] hover:text-terracotta-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Draft PO
            </Button>
          </div>
        </form>
      </Modal>

      {/* Purchase Detail Modal */}
      <Modal
        open={Boolean(selectedPo)}
        onClose={() => setSelectedPo(null)}
        title={selectedPo ? `${selectedPo.refNo || `PO #${selectedPo.id}`}` : ''}
        subtitle={selectedPo ? `${selectedPo.dealerName} · Ordered ${formatDate(selectedPo.orderDate)}` : undefined}
        size="lg"
      >
        {selectedPo && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={statusTone[selectedPo.status]}>{selectedPo.status}</Badge>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPo.status === 'DRAFT' && (
                  <Button
                    size="sm"
                    onClick={() => runPoAction(() => api.placePurchase(selectedPo.id), 'Purchase order placed')}
                    loading={saving}
                    icon={<Send className="w-3.5 h-3.5" />}
                  >
                    Place Order
                  </Button>
                )}
                {(selectedPo.status === 'ORDERED' || selectedPo.status === 'PARTIALLY_RECEIVED') && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => setSubMode('receive')}
                    icon={<PackageCheck className="w-3.5 h-3.5" />}
                  >
                    Receive Stock
                  </Button>
                )}
                {selectedPo.status === 'PARTIALLY_RECEIVED' && (
                  <Button
                    size="sm"
                    variant="gold"
                    onClick={() => runPoAction(() => api.closePurchase(selectedPo.id), 'Order short-closed to received quantities')}
                    loading={saving}
                    icon={<CheckSquare className="w-3.5 h-3.5" />}
                  >
                    Short-Close
                  </Button>
                )}
                {selectedPo.status !== 'DRAFT' && selectedPo.status !== 'CANCELLED' && selectedPo.balance > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSubMode('pay')}
                    icon={<CreditCard className="w-3.5 h-3.5" />}
                  >
                    Record Payment
                  </Button>
                )}
                {(selectedPo.status === 'DRAFT' || selectedPo.status === 'ORDERED') && selectedPo.amountPaid === 0 && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => runPoAction(() => api.cancelPurchase(selectedPo.id), 'Purchase order cancelled')}
                    loading={saving}
                    icon={<Ban className="w-3.5 h-3.5" />}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#e2ece7] dark:border-[#1a3128] overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7faf8] dark:bg-[#0a1612] text-[#5a7267]">
                  <tr>
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-3 text-right">Ordered</th>
                    <th className="py-2.5 px-3 text-right">Received</th>
                    <th className="py-2.5 px-4 text-right">Unit Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
                  {selectedPo.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-4 font-semibold text-[#102019] dark:text-white">{item.productName}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{item.qtyOrdered}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-forest-700 dark:text-emerald-400">
                        {item.qtyReceived}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">{formatMoney(item.unitCost, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]">
                <p className="text-[11px] text-[#647d72]">Order Total</p>
                <p className="text-sm font-extrabold font-mono mt-0.5">{formatMoney(selectedPo.total, currency)}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]">
                <p className="text-[11px] text-[#647d72]">Paid</p>
                <p className="text-sm font-extrabold font-mono text-forest-700 dark:text-emerald-400 mt-0.5">
                  {formatMoney(selectedPo.amountPaid, currency)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]">
                <p className="text-[11px] text-[#647d72]">Balance Owed</p>
                <p className="text-sm font-extrabold font-mono text-gold-700 dark:text-amber-300 mt-0.5">
                  {formatMoney(selectedPo.balance, currency)}
                </p>
              </div>
            </div>

            {subMode === 'receive' && (
              <form
                onSubmit={(e) => handleReceiveSubmit(e, selectedPo.id)}
                className="p-4 rounded-xl bg-forest-50 dark:bg-forest-950/60 border border-forest-200 dark:border-forest-800 space-y-3"
              >
                <p className="text-xs font-bold text-forest-900 dark:text-forest-200">Receive Arrived Quantities</p>
                {selectedPo.items.map((item) => {
                  const rem = Math.max(0, item.qtyOrdered - item.qtyReceived);
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-[#102019] dark:text-white">
                        {item.productName} <span className="text-[#647d72]">(remaining {rem})</span>
                      </span>
                      <input
                        type="number"
                        min="0"
                        max={rem}
                        disabled={rem === 0}
                        value={receiveQtys[item.id] ?? 0}
                        onChange={(e) => setReceiveQtys((p) => ({ ...p, [item.id]: Number(e.target.value) }))}
                        className="w-20 h-8 px-2 text-right font-mono rounded-lg border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16]"
                      />
                    </div>
                  );
                })}
                <div className="flex justify-end gap-2">
                  <Button size="sm" type="button" variant="outline" onClick={() => setSubMode('none')}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" loading={saving}>
                    Confirm Stock Receipt
                  </Button>
                </div>
              </form>
            )}

            {subMode === 'pay' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runPoAction(
                    () => api.payPurchase(selectedPo.id, { amount: Number(payAmount), method: payMethod }),
                    'Dealer payment recorded'
                  );
                }}
                className="p-4 rounded-xl bg-gold-50 dark:bg-amber-950/40 border border-gold-400/40 space-y-3"
              >
                <p className="text-xs font-bold text-gold-700 dark:text-amber-300">Record Dealer Payment</p>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={`Amount (${currency})`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={selectedPo.balance}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                  <Select label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                    <option value="TRANSFER">TRANSFER</option>
                    <option value="CASH">CASH</option>
                    <option value="CARD">CARD</option>
                    <option value="OTHER">OTHER</option>
                  </Select>
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" type="button" variant="outline" onClick={() => setSubMode('none')}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" variant="gold" loading={saving}>
                    Save Payment
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
