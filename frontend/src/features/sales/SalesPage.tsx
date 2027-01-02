import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingBag,
  Receipt,
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Building,
  Wallet,
  RotateCcw,
  Ban,
  CheckCircle2,
  FileDown,
} from 'lucide-react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useOffline } from '../../context/OfflineContext';
import { PaymentMethod, ProductResponse, SaleResponse, SaleStatus, SaleSummary } from '../../types/api';
import { formatDateTime, formatMoney } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, Pagination } from '../../components/ui/EmptyState';
import { IconTooltip } from '../../components/ui/IconTooltip';

interface CartLine {
  product: ProductResponse;
  quantity: number;
  unitPrice: number;
}

const statusTone: Record<SaleStatus, BadgeTone> = {
  COMPLETED: 'emerald',
  RETURNED: 'gold',
  VOIDED: 'danger',
};

const makeIdempotencyKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `sale-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function SalesPage() {
  const { settings, demo, isManagerUp, refreshMeta } = useAuth();
  const { isOnline, queueOfflineSale } = useOffline();
  const toast = useToast();
  const currency = settings?.currency ?? 'NGN';

  const [tab, setTab] = useState<'pos' | 'history'>('pos');
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [posSearch, setPosSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [isCredit, setIsCredit] = useState(false);
  const [amountPaid, setAmountPaid] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(makeIdempotencyKey);
  const [checkingOut, setCheckingOut] = useState(false);
  const [lastCompletedSale, setLastCompletedSale] = useState<SaleResponse | null>(null);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<number | null>(null);
  const checkoutRef = useRef<HTMLFormElement>(null);

  // History state
  const [sales, setSales] = useState<SaleSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Detail modal
  const [selectedSale, setSelectedSale] = useState<SaleResponse | null>(null);
  const [actionMode, setActionMode] = useState<'none' | 'pay' | 'void' | 'return'>('none');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [voidReason, setVoidReason] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnQtys, setReturnQtys] = useState<Record<number, number>>({});
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadProducts = useCallback(async (searchText?: string) => {
    try {
      const q = searchText?.trim() || undefined;
      const res = await api.listProducts({ q, page: 0, size: 100 });
      setProducts(res.content);
    } catch (err) {
      toast.error('Failed to load products', err instanceof Error ? err.message : undefined);
    }
  }, [toast]);

  const loadSales = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await api.listSales({
        status: (statusFilter || undefined) as SaleStatus | undefined,
        customer: customerFilter || undefined,
        page,
        size: 20,
      });
      setSales(res.content);
      setTotalPages(res.page.totalPages);
      setTotalElements(res.page.totalElements);
    } catch (err) {
      toast.error('Failed to load sales', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingHistory(false);
    }
  }, [statusFilter, customerFilter, page, toast]);

  useEffect(() => {
    const t = setTimeout(() => loadProducts(posSearch), posSearch ? 180 : 0);
    return () => clearTimeout(t);
  }, [loadProducts, posSearch]);

  useEffect(() => {
    if (tab === 'history') loadSales();
  }, [tab, loadSales]);

  useEffect(() => {
    const onSynced = () => {
      void loadProducts(posSearch);
      if (tab === 'history') void loadSales();
    };
    window.addEventListener('inventory:offline-synced', onSynced);
    return () => window.removeEventListener('inventory:offline-synced', onSynced);
  }, [loadProducts, loadSales, posSearch, tab]);

  const filteredPosProducts = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    return products.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.category ?? '').toLowerCase().includes(q)
    );
  }, [products, posSearch]);

  const addToCart = (p: ProductResponse) => {
    if (p.quantityOnHand <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === p.id);
      if (idx >= 0) {
        const nextQty = Math.min(p.quantityOnHand, prev[idx].quantity + 1);
        return prev.map((c, i) => (i === idx ? { ...c, quantity: nextQty } : c));
      }
      return [...prev, { product: p, quantity: 1, unitPrice: p.sellingPrice }];
    });
    setIdempotencyKey(makeIdempotencyKey());
  };

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const next = Math.min(c.product.quantityOnHand, c.quantity + delta);
          return next <= 0 ? null : { ...c, quantity: next };
        })
        .filter((x): x is CartLine => x !== null)
    );
    setIdempotencyKey(makeIdempotencyKey());
  };

  const updateCartPrice = (productId: number, price: number) => {
    setCart((prev) => prev.map((c) => (c.product.id === productId ? { ...c, unitPrice: Math.max(0, price) } : c)));
    setIdempotencyKey(makeIdempotencyKey());
  };

  const subtotal = cart.reduce((acc, c) => acc + c.unitPrice * c.quantity, 0);
  const discountNum = isManagerUp ? Math.max(0, Number(discount || 0)) : 0;
  const total = Math.max(0, subtotal - discountNum);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setCheckingOut(true);
    const paidVal = isCredit ? Number(amountPaid || 0) : total;
    const salePayload = {
      customerName: customerName.trim() || undefined,
      discount: discountNum > 0 ? discountNum : undefined,
      paymentMethod: paidVal > 0 ? paymentMethod : null,
      amountPaid: isCredit ? paidVal : undefined,
      items: cart.map((c) => ({
        productId: c.product.id,
        quantity: c.quantity,
        unitPrice: isManagerUp && c.unitPrice !== c.product.sellingPrice ? c.unitPrice : null,
      })),
    };

    const queueLocally = async () => {
      const offlineSale = await queueOfflineSale({
        idempotencyKey,
        payload: salePayload,
        displayItems: cart.map((c) => ({
          productId: c.product.id,
          productName: c.product.name,
          unit: c.product.unit,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
        })),
        subtotal,
        discount: discountNum,
        total,
        amountPaid: paidVal,
        paymentMethod: paidVal > 0 ? paymentMethod : null,
      });
      toast.warning(
        `Sale ${offlineSale.receiptNo} saved offline`,
        'Receipt is ready now. Stock & sale will sync automatically when internet returns.'
      );
      setLastCompletedSale(offlineSale);
      setCart([]);
      setCustomerName('');
      setDiscount('0');
      setIsCredit(false);
      setAmountPaid('');
      setIdempotencyKey(makeIdempotencyKey());
      await loadProducts(posSearch);
    };

    try {
      if (!demo && !isOnline) {
        if (isCredit && !customerName.trim()) {
          throw new Error('A customer name is required when the sale is not paid in full');
        }
        if (discountNum > subtotal) {
          throw new Error('The discount is bigger than the sale amount');
        }
        await queueLocally();
        return;
      }
      const sale = await api.checkout(salePayload, idempotencyKey);
      toast.success(`Sale ${sale.receiptNo} completed`, `Total: ${formatMoney(sale.total, currency)}`);
      setLastCompletedSale(sale);
      setCart([]);
      setCustomerName('');
      setDiscount('0');
      setIsCredit(false);
      setAmountPaid('');
      setIdempotencyKey(makeIdempotencyKey());
      await Promise.all([loadProducts(posSearch), refreshMeta()]);
    } catch (err) {
      if (!demo && err instanceof ApiError && err.status === 0) {
        try {
          await queueLocally();
          return;
        } catch (queueErr) {
          toast.error('Offline save failed', queueErr instanceof Error ? queueErr.message : undefined);
          return;
        }
      }
      toast.error('Checkout failed', err instanceof Error ? err.message : undefined);
    } finally {
      setCheckingOut(false);
    }
  };

  const handleDownloadReceipt = async (saleId: number, receiptNo: string, saleObj?: SaleResponse) => {
    setDownloadingReceiptId(saleId);
    try {
      const offlineFallback =
        saleObj && settings
          ? { sale: saleObj, settings, products }
          : undefined;
      await api.downloadSaleReceiptPdf(saleId, receiptNo, offlineFallback);
      toast.success('Receipt downloaded', `Saved receipt-${receiptNo}.pdf`);
    } catch (err) {
      toast.error('Could not download receipt', err instanceof Error ? err.message : undefined);
    } finally {
      setDownloadingReceiptId(null);
    }
  };

  const openSaleDetail = async (id: number) => {
    try {
      const full = await api.getSale(id);
      setSelectedSale(full);
      setActionMode('none');
      setPayAmount(String(full.balance));
      setVoidReason('');
      setReturnReason('');
      setReturnQtys({});
    } catch (err) {
      toast.error('Could not load sale', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    setSubmittingAction(true);
    try {
      const updated = await api.paySale(selectedSale.id, { amount: Number(payAmount), method: payMethod });
      setSelectedSale(updated);
      setActionMode('none');
      toast.success('Payment recorded', `Remaining balance: ${formatMoney(updated.balance, currency)}`);
      await Promise.all([loadSales(), refreshMeta()]);
    } catch (err) {
      toast.error('Payment failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleVoidSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    setSubmittingAction(true);
    try {
      const updated = await api.voidSale(selectedSale.id, voidReason);
      setSelectedSale(updated);
      setActionMode('none');
      toast.success(`Sale ${updated.receiptNo} voided`, 'Unreturned items were restored to stock.');
      await Promise.all([loadSales(), loadProducts(), refreshMeta()]);
    } catch (err) {
      toast.error('Void failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReturnItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    const lines = Object.entries(returnQtys)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => ({ itemId: Number(itemId), quantity }));
    if (lines.length === 0) {
      toast.warning('Select items', 'Choose at least one item quantity to return.');
      return;
    }
    setSubmittingAction(true);
    try {
      const updated = await api.returnSaleItems(selectedSale.id, { reason: returnReason, lines });
      setSelectedSale(updated);
      setActionMode('none');
      toast.success('Return processed', `Stock restored. Refunded: ${formatMoney(updated.refundedAmount, currency)}`);
      await Promise.all([loadSales(), loadProducts(), refreshMeta()]);
    } catch (err) {
      toast.error('Return failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#e7f0eb] dark:bg-[#11221b] border border-[#d6e2dc] dark:border-[#1d362c]">
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              tab === 'pos' ? 'bg-forest-700 text-white shadow-sm' : 'text-[#4c655a] dark:text-[#8ba89c]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            Sales Counter
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              tab === 'history' ? 'bg-forest-700 text-white shadow-sm' : 'text-[#4c655a] dark:text-[#8ba89c]'
            }`}
          >
            <Receipt className="w-4 h-4" />
            Receipts &amp; History
          </button>
        </div>
      </div>

      {tab === 'pos' && lastCompletedSale && (
        <div className="p-4 rounded-2xl bg-forest-50 dark:bg-forest-950/70 border border-forest-300 dark:border-forest-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-forest-700 text-white">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-forest-950 dark:text-white">
                Sale {lastCompletedSale.receiptNo} completed — {formatMoney(lastCompletedSale.total, currency)}
              </p>
              <p className="text-xs text-[#4b655a] dark:text-[#9cb7ab]">
                Buyer: {lastCompletedSale.customerName || 'Walk-in Customer'}
                {lastCompletedSale.discount > 0 ? ` · Discount: ${formatMoney(lastCompletedSale.discount, currency)}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="gold"
              loading={downloadingReceiptId === lastCompletedSale.id}
              onClick={() => handleDownloadReceipt(lastCompletedSale.id, lastCompletedSale.receiptNo, lastCompletedSale)}
              icon={<FileDown className="w-4 h-4" />}
            >
              Download Receipt PDF
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLastCompletedSale(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Side: Scannable Vertical Product List */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6d857a] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search item name, SKU, or category..."
                value={posSearch}
                onChange={(e) => setPosSearch(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16] text-sm focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20"
              />
            </div>

            <div className="card-surface overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f7faf8] dark:bg-[#0a1612] border-b border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#5a7267] dark:text-[#86a497]">
                <span>Available Items ({filteredPosProducts.length})</span>
                <span>Unit Price · Add</span>
              </div>

              {filteredPosProducts.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#647d72]">No matching products found.</div>
              ) : (
                <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] max-h-[600px] overflow-y-auto">
                  {filteredPosProducts.map((p, idx) => {
                    const inCart = cart.find((c) => c.product.id === p.id)?.quantity ?? 0;
                    const out = p.quantityOnHand <= 0;
                    return (
                      <div
                        key={p.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          inCart > 0
                            ? 'bg-forest-50/70 dark:bg-forest-950/50 border-l-4 border-l-forest-600 dark:border-l-forest-400'
                            : idx % 2 === 1
                            ? 'bg-[#fafcfb] dark:bg-[#0a1612]/40'
                            : ''
                        } ${out ? 'opacity-55' : 'hover:bg-forest-50/50 dark:hover:bg-forest-950/30'}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#0d1e17] dark:text-white truncate">{p.name}</p>
                            <Badge tone={out ? 'danger' : p.lowStock ? 'gold' : 'emerald'}>
                              {p.quantityOnHand} {p.unit}
                            </Badge>
                            {p.expiringSoon && <Badge tone="gold">Exp ≤1y</Badge>}
                          </div>
                          <p className="text-xs font-mono text-[#647d72] dark:text-[#86a497] mt-0.5">
                            {p.sku}
                            {p.category ? ` · ${p.category}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-extrabold font-mono tabular-nums text-forest-800 dark:text-forest-300">
                            {formatMoney(p.sellingPrice, currency)}
                          </span>

                          {inCart > 0 ? (
                            <div className="inline-flex items-center gap-1 bg-white dark:bg-[#0d1b16] rounded-lg border border-forest-400/60 p-0.5">
                              <button
                                type="button"
                                onClick={() => updateCartQty(p.id, -1)}
                                className="p-1 rounded hover:bg-forest-50 dark:hover:bg-forest-950"
                                aria-label={`Remove one ${p.name}`}
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-extrabold font-mono">{inCart}</span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(p.id, 1)}
                                disabled={inCart >= p.quantityOnHand}
                                className="p-1 rounded hover:bg-forest-50 dark:hover:bg-forest-950 disabled:opacity-40"
                                aria-label={`Add one more ${p.name}`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={out}
                              onClick={() => addToCart(p)}
                              icon={<Plus className="w-3.5 h-3.5" />}
                            >
                              Add
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Checkout Panel */}
          <form ref={checkoutRef} onSubmit={handleCheckout} className="lg:col-span-5 card-surface overflow-hidden lg:sticky lg:top-20 scroll-mt-20">
            <div className="px-5 py-4 bg-forest-800 dark:bg-[#0b231b] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-gold-400" />
                <h3 className="text-sm font-bold">Checkout Summary</h3>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-forest-200 hover:text-white underline"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#647d72] dark:text-[#86a497]">
                  Click products on the left to build a basket.
                </div>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {cart.map((line) => (
                    <div
                      key={line.product.id}
                      className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] border border-[#e0ebe5] dark:border-[#1b332a]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#102019] dark:text-white truncate">{line.product.name}</p>
                          <p className="text-[11px] font-mono text-[#647d72]">
                            {formatMoney(line.unitPrice, currency)} each
                          </p>
                        </div>
                        <IconTooltip label="Remove">
                          <button
                            type="button"
                            aria-label="Remove"
                            onClick={() => updateCartQty(line.product.id, -line.quantity)}
                            className="text-[#7c9489] hover:text-terracotta-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </IconTooltip>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1 bg-white dark:bg-[#0d1b16] rounded-lg border border-[#d6e2dc] dark:border-[#244236] p-0.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.product.id, -1)}
                            className="p-1 rounded hover:bg-forest-50 dark:hover:bg-forest-950"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-bold font-mono">{line.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.product.id, 1)}
                            className="p-1 rounded hover:bg-forest-50 dark:hover:bg-forest-950"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isManagerUp && (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.unitPrice}
                            onChange={(e) => updateCartPrice(line.product.id, Number(e.target.value))}
                            title="Manager price override"
                            className="w-20 h-7 px-2 text-right text-xs font-mono rounded-lg border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16]"
                          />
                        )}

                        <span className="text-xs font-extrabold font-mono text-[#102019] dark:text-white">
                          {formatMoney(line.unitPrice * line.quantity, currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Discount & Customer */}
              <div className="space-y-3 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
                <Input
                  label={isCredit ? 'Customer Name * (required for credit)' : 'Customer Name (optional)'}
                  placeholder="e.g. Boma Diepreye or walk-in customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required={isCredit}
                />

                {isManagerUp && (
                  <Input
                    label={`Discount (${currency}) — Manager/Owner`}
                    type="number"
                    step="0.01"
                    min="0"
                    max={subtotal}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                )}

                {/* Payment Method */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">Payment Method</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'CASH', icon: <Banknote className="w-3.5 h-3.5" /> },
                        { id: 'CARD', icon: <CreditCard className="w-3.5 h-3.5" /> },
                        { id: 'TRANSFER', icon: <Building className="w-3.5 h-3.5" /> },
                        { id: 'OTHER', icon: <Wallet className="w-3.5 h-3.5" /> },
                      ] as { id: PaymentMethod; icon: React.ReactNode }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`flex flex-col items-center justify-center py-2 rounded-xl border text-[10px] font-bold gap-1 transition-all ${
                          paymentMethod === m.id
                            ? 'bg-forest-700 text-white border-forest-700'
                            : 'bg-white dark:bg-[#091511] border-[#c7d7cf] dark:border-[#244236] text-[#4c655a] dark:text-[#9cb7ab]'
                        }`}
                      >
                        {m.icon}
                        {m.id}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Credit Sale toggle */}
                <label className="flex items-center gap-2 text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isCredit}
                    onChange={(e) => setIsCredit(e.target.checked)}
                    className="rounded border-forest-500 text-forest-700 focus:ring-forest-500"
                  />
                  Partial payment / Credit sale
                </label>

                {isCredit && (
                  <Input
                    label={`Amount Paid Now (${currency})`}
                    type="number"
                    step="0.01"
                    min="0"
                    max={total}
                    placeholder="0.00"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                  />
                )}
              </div>

              {/* Totals */}
              <div className="p-3.5 rounded-xl bg-forest-50 dark:bg-forest-950/70 border border-forest-200 dark:border-forest-800 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#4f675c] dark:text-[#9cb7ab]">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatMoney(subtotal, currency)}</span>
                </div>
                {discountNum > 0 && (
                  <div className="flex justify-between text-gold-700 dark:text-amber-300">
                    <span>Discount</span>
                    <span className="font-mono">-{formatMoney(discountNum, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-forest-900 dark:text-white pt-1.5 border-t border-forest-200 dark:border-forest-800">
                  <span>Total</span>
                  <span className="font-mono">{formatMoney(total, currency)}</span>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                loading={checkingOut}
                disabled={cart.length === 0}
                className="w-full"
                icon={<CheckCircle2 className="w-4 h-4" />}
              >
                Complete Sale · {formatMoney(total, currency)}
              </Button>
            </div>
          </form>

          {/* Mobile Sticky Jump-to-Checkout Bar when cart has items */}
          {cart.length > 0 && (
            <div className="lg:hidden fixed bottom-[72px] inset-x-3 z-20">
              <button
                type="button"
                onClick={() => checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="w-full px-4 py-3 rounded-2xl bg-forest-800 dark:bg-forest-700 text-white shadow-xl border border-gold-400/40 flex items-center justify-between gap-3"
              >
                <span className="flex items-center gap-2 text-xs font-bold">
                  <ShoppingBag className="w-4 h-4 text-gold-300" />
                  {cart.reduce((acc, c) => acc + c.quantity, 0)} item(s) in basket
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold font-mono text-gold-300">
                  {formatMoney(total, currency)} · Checkout ↓
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Sales History Tab */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
            <div className="w-full sm:w-60">
              <Input
                label="Customer"
                placeholder="Filter by customer name..."
                value={customerFilter}
                onChange={(e) => {
                  setCustomerFilter(e.target.value);
                  setPage(0);
                }}
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                label="Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All Statuses</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="RETURNED">RETURNED</option>
                <option value="VOIDED">VOIDED</option>
              </Select>
            </div>
          </div>

          <div className="card-surface overflow-hidden">
            {loadingHistory ? (
              <div className="p-12 text-center text-sm text-[#647d72]">Loading sales...</div>
            ) : sales.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-6 h-6" />}
                title="No sales found"
                description="Completed, credit, returned, and voided sales will appear here."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#e2ece7] dark:border-[#1a3128] bg-[#f7faf8] dark:bg-[#0a1612] text-[11px] font-bold uppercase tracking-wider text-[#5a7267] dark:text-[#86a497]">
                        <th className="py-3.5 px-5">Receipt</th>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Total</th>
                        <th className="py-3.5 px-4 text-right">Balance</th>
                        <th className="py-3.5 px-5 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] text-sm">
                      {sales.map((s) => (
                        <tr key={s.id} className="hover:bg-forest-50/40 dark:hover:bg-forest-950/30">
                          <td className="py-3.5 px-5 font-mono font-bold text-forest-800 dark:text-forest-300">
                            {s.receiptNo}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#5d7469] dark:text-[#8ba89c]">
                            {formatDateTime(s.soldAt)}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-[#102019] dark:text-white">
                            {s.customerName || 'Walk-in'}
                          </td>
                          <td className="py-3.5 px-4">
                            <Badge tone={statusTone[s.status]}>{s.status}</Badge>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums">
                            {formatMoney(s.total, currency)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            {s.balance > 0 && s.status === 'COMPLETED' ? (
                              <span className="font-bold text-gold-700 dark:text-amber-300">
                                {formatMoney(s.balance, currency)}
                              </span>
                            ) : (
                              <span className="text-[#7c9489]">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={downloadingReceiptId === s.id}
                                onClick={() => handleDownloadReceipt(s.id, s.receiptNo)}
                                icon={<FileDown className="w-3.5 h-3.5" />}
                              >
                                Receipt
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => openSaleDetail(s.id)}>
                                Manage
                              </Button>
                            </div>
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
        </div>
      )}

      {/* Sale Detail Modal */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title={selectedSale ? `Receipt ${selectedSale.receiptNo}` : ''}
        subtitle={
          selectedSale
            ? `${selectedSale.customerName || 'Walk-in customer'} · ${formatDateTime(selectedSale.soldAt)}`
            : undefined
        }
        size="lg"
      >
        {selectedSale && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone={statusTone[selectedSale.status]}>{selectedSale.status}</Badge>
                {selectedSale.refundedAmount > 0 && (
                  <Badge tone="gold">Refunded: {formatMoney(selectedSale.refundedAmount, currency)}</Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="gold"
                  loading={downloadingReceiptId === selectedSale.id}
                  onClick={() => handleDownloadReceipt(selectedSale.id, selectedSale.receiptNo)}
                  icon={<FileDown className="w-3.5 h-3.5" />}
                >
                  Download Receipt PDF
                </Button>
                {selectedSale.status === 'COMPLETED' && (
                  <>
                    {selectedSale.balance > 0 && (
                      <Button size="sm" variant="primary" onClick={() => setActionMode('pay')}>
                        Collect Balance
                      </Button>
                    )}
                    {isManagerUp && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setActionMode('return')}
                          icon={<RotateCcw className="w-3.5 h-3.5" />}
                        >
                          Return Items
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setActionMode('void')}
                          icon={<Ban className="w-3.5 h-3.5" />}
                        >
                          Void Sale
                        </Button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            {selectedSale.voidReason && (
              <div className="p-3 rounded-xl bg-terracotta-50 dark:bg-red-950/40 text-xs text-terracotta-700 dark:text-red-300">
                <strong>Void reason:</strong> {selectedSale.voidReason}
              </div>
            )}

            {/* Line items */}
            <div className="rounded-xl border border-[#e2ece7] dark:border-[#1a3128] overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7faf8] dark:bg-[#0a1612] text-[#5a7267]">
                  <tr>
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Returned</th>
                    <th className="py-2.5 px-3 text-right">Price</th>
                    <th className="py-2.5 px-4 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
                  {selectedSale.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-4 font-semibold text-[#102019] dark:text-white">{item.productName}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-gold-700 dark:text-amber-300">
                        {item.qtyReturned > 0 ? item.qtyReturned : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatMoney(item.unitPrice, currency)}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">
                        {formatMoney(item.lineTotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]">
                <p className="text-[11px] text-[#647d72]">Net Total</p>
                <p className="text-sm font-extrabold font-mono mt-0.5">{formatMoney(selectedSale.total, currency)}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]">
                <p className="text-[11px] text-[#647d72]">Paid</p>
                <p className="text-sm font-extrabold font-mono text-forest-700 dark:text-emerald-400 mt-0.5">
                  {formatMoney(selectedSale.amountPaid, currency)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612]">
                <p className="text-[11px] text-[#647d72]">Balance</p>
                <p className="text-sm font-extrabold font-mono text-gold-700 dark:text-amber-300 mt-0.5">
                  {formatMoney(selectedSale.balance, currency)}
                </p>
              </div>
            </div>

            {/* Action subforms */}
            {actionMode === 'pay' && (
              <form onSubmit={handleCollectPayment} className="p-4 rounded-xl bg-forest-50 dark:bg-forest-950/60 border border-forest-200 dark:border-forest-800 space-y-3">
                <p className="text-xs font-bold text-forest-900 dark:text-forest-200">Collect Customer Instalment</p>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={`Amount (${currency})`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={selectedSale.balance}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                  <Select label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                    <option value="CASH">CASH</option>
                    <option value="CARD">CARD</option>
                    <option value="TRANSFER">TRANSFER</option>
                    <option value="OTHER">OTHER</option>
                  </Select>
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" type="button" variant="outline" onClick={() => setActionMode('none')}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" loading={submittingAction}>
                    Record Payment
                  </Button>
                </div>
              </form>
            )}

            {actionMode === 'void' && (
              <form onSubmit={handleVoidSale} className="p-4 rounded-xl bg-terracotta-50 dark:bg-red-950/40 border border-terracotta-500/30 space-y-3">
                <p className="text-xs font-bold text-terracotta-700 dark:text-red-300">Void Entire Sale</p>
                <Input
                  label="Reason *"
                  placeholder="Customer changed mind, duplicate checkout..."
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  required
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" type="button" variant="outline" onClick={() => setActionMode('none')}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" variant="danger" loading={submittingAction}>
                    Confirm Void
                  </Button>
                </div>
              </form>
            )}

            {actionMode === 'return' && (
              <form onSubmit={handleReturnItems} className="p-4 rounded-xl bg-gold-50 dark:bg-amber-950/40 border border-gold-400/40 space-y-3">
                <p className="text-xs font-bold text-gold-700 dark:text-amber-300">Process Partial or Full Return</p>
                <div className="space-y-2">
                  {selectedSale.items.map((item) => {
                    const max = item.quantity - item.qtyReturned;
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-[#102019] dark:text-white">
                          {item.productName} <span className="text-[#647d72]">(max {max})</span>
                        </span>
                        <input
                          type="number"
                          min="0"
                          max={max}
                          disabled={max <= 0}
                          value={returnQtys[item.id] ?? 0}
                          onChange={(e) => setReturnQtys((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))}
                          className="w-20 h-8 px-2 text-right font-mono rounded-lg border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16]"
                        />
                      </div>
                    );
                  })}
                </div>
                <Input
                  label="Return Reason *"
                  placeholder="Damaged item, wrong size..."
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  required
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" type="button" variant="outline" onClick={() => setActionMode('none')}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" variant="gold" loading={submittingAction}>
                    Process Return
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
