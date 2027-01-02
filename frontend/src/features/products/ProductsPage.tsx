import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Plus,
  SlidersHorizontal,
  Edit3,
  Trash2,
  RotateCcw,
  Package,
  AlertTriangle,
  PackageX,
  ScanLine,
  CalendarClock,
  Sparkles,
} from 'lucide-react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { DealerResponse, ProductRequest, ProductResponse } from '../../types/api';
import { formatDate, formatMoney } from '../../utils/format';
import { generateSkuFromName } from '../../utils/labelParser';
import {
  COMMON_CATEGORIES,
  COMMON_UNITS,
  inferProductDefaults,
  ProductSuggestion,
  searchProductSuggestions,
} from '../../utils/productSuggestions';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, Pagination } from '../../components/ui/EmptyState';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { ProductScannerModal } from './ProductScannerModal';

export function ProductsPage() {
  const { settings, isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const currency = settings?.currency ?? 'NGN';

  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [trashItems, setTrashItems] = useState<ProductResponse[]>([]);
  const [dealers, setDealers] = useState<DealerResponse[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'out' | 'expiring'>(() => {
    const f = searchParams.get('filter');
    return f === 'low' || f === 'out' || f === 'expiring' ? f : 'all';
  });
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(() => searchParams.get('trash') === '1');
  const [scannerOpen, setScannerOpen] = useState(() => searchParams.get('scan') === '1');
  const [editing, setEditing] = useState<ProductResponse | null>(null);
  const [adjustProduct, setAdjustProduct] = useState<ProductResponse | null>(null);

  // Product form fields
  const [sku, setSku] = useState('');
  const [skuCustomized, setSkuCustomized] = useState(false);
  const [name, setName] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [unit, setUnit] = useState('piece');
  const [category, setCategory] = useState('');
  const [costPrice, setCostPrice] = useState('0.00');
  const [sellingPrice, setSellingPrice] = useState('0.00');
  const [openingQuantity, setOpeningQuantity] = useState('0');
  const [referenceLevel, setReferenceLevel] = useState('');
  const [reorderPct, setReorderPct] = useState('');
  const [preferredDealerId, setPreferredDealerId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isManagerUp) return;
    let changed = false;
    const next = new URLSearchParams(searchParams);
    if (searchParams.get('scan') === '1') {
      setScannerOpen(true);
      next.delete('scan');
      changed = true;
    }
    if (searchParams.get('trash') === '1') {
      setTrashOpen(true);
      next.delete('trash');
      changed = true;
    }
    if (changed) {
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, isManagerUp]);

  // Adjust form
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dealersRes, trashedRes] = await Promise.all([
        api.listDealers(),
        isManagerUp ? api.listTrashedProducts().catch(() => [] as ProductResponse[]) : Promise.resolve([]),
      ]);
      setDealers(dealersRes);
      setTrashItems(trashedRes);
      if (filter === 'all') {
        const res = await api.listProducts({ q: query || undefined, page, size: 20 });
        setProducts(res.content);
        setTotalPages(res.page.totalPages);
        setTotalElements(res.page.totalElements);
      } else if (filter === 'expiring') {
        const exp = await api.listExpiringProducts();
        const filtered = exp.filter((p) => {
          return (
            !query.trim() ||
            p.name.toLowerCase().includes(query.trim().toLowerCase()) ||
            p.sku.toLowerCase().includes(query.trim().toLowerCase())
          );
        });
        setProducts(filtered);
        setTotalPages(1);
        setTotalElements(filtered.length);
      } else {
        const low = await api.listLowStock();
        const filtered = low.filter((p) => {
          const matchesQ =
            !query.trim() ||
            p.name.toLowerCase().includes(query.trim().toLowerCase()) ||
            p.sku.toLowerCase().includes(query.trim().toLowerCase());
          return matchesQ && (filter === 'out' ? p.quantityOnHand === 0 : true);
        });
        setProducts(filtered);
        setTotalPages(1);
        setTotalElements(filtered.length);
      }
    } catch (err) {
      toast.error('Failed to load products', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [query, filter, page, isManagerUp, toast]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setSku('');
    setSkuCustomized(false);
    setName('');
    setSuggestionsOpen(false);
    setActiveSuggestionIdx(0);
    setUnit('piece');
    setCategory('');
    setCostPrice('');
    setSellingPrice('');
    setOpeningQuantity('0');
    setReferenceLevel('');
    setReorderPct('');
    setPreferredDealerId('');
    setExpiryDate('');
    setFieldErrors({});
    setFormOpen(true);
  };

  const openEdit = (p: ProductResponse) => {
    setEditing(p);
    setSku(p.sku);
    setSkuCustomized(true);
    setName(p.name);
    setUnit(p.unit);
    setCategory(p.category ?? '');
    setCostPrice(String(p.costPrice));
    setSellingPrice(String(p.sellingPrice));
    setOpeningQuantity(String(p.quantityOnHand));
    setReferenceLevel(String(p.referenceLevel));
    setReorderPct(p.reorderPct !== null ? String(p.reorderPct) : '');
    setPreferredDealerId(p.preferredDealerId ? String(p.preferredDealerId) : '');
    setExpiryDate(p.expiryDate ?? '');
    setFieldErrors({});
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    const payload: ProductRequest = {
      sku,
      name,
      unit: unit || 'piece',
      category: category || undefined,
      costPrice: Number(costPrice),
      sellingPrice: Number(sellingPrice),
      referenceLevel: referenceLevel !== '' ? Number(referenceLevel) : null,
      reorderPct: reorderPct !== '' ? Number(reorderPct) : null,
      preferredDealerId: preferredDealerId ? Number(preferredDealerId) : null,
      openingQuantity: editing ? null : Number(openingQuantity || 0),
      expiryDate: expiryDate || null,
    };
    try {
      if (editing) {
        await api.updateProduct(editing.id, payload);
        toast.success('Product updated', `${name} saved successfully.`);
      } else {
        await api.createProduct(payload);
        toast.success('Product created', `${name} added to catalog.`);
      }
      setFormOpen(false);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      if (err instanceof ApiError && err.errors) setFieldErrors(err.errors);
      toast.error('Could not save product', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;
    setSaving(true);
    try {
      const mv = await api.adjustStock({
        productId: adjustProduct.id,
        delta: Number(delta),
        reason,
      });
      toast.success('Stock adjusted', `${adjustProduct.name} is now ${mv.quantityAfter} ${adjustProduct.unit}.`);
      setAdjustProduct(null);
      setDelta('');
      setReason('');
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Adjustment failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (p: ProductResponse) => {
    const accepted = await confirm({
      title: 'Move Product to Trash?',
      message: `Move "${p.name}" (${p.sku}) to Trash? You can restore it anytime within 30 days.`,
      confirmLabel: 'Move to Trash',
      cancelLabel: 'Decline',
      tone: 'warning',
    });
    if (!accepted) return;
    try {
      await api.archiveProduct(p.id);
      toast.success('Moved to Trash', `${p.name} will be kept in Trash for 30 days.`);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleRestore = async (p: ProductResponse) => {
    try {
      await api.restoreProduct(p.id);
      toast.success('Product restored', `${p.name} is back in your active catalog.`);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Restore failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeletePermanent = async (p: ProductResponse) => {
    const accepted = await confirm({
      title: 'Delete Permanently?',
      message: `Permanently delete "${p.name}" (${p.sku}) from Trash? This action cannot be undone.`,
      confirmLabel: 'Delete Permanently',
      cancelLabel: 'Decline',
      tone: 'danger',
    });
    if (!accepted) return;
    try {
      await api.deleteFromTrash(p.id);
      toast.success('Deleted permanently', `${p.name} removed from Trash.`);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Permanent delete failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleClearTrash = async () => {
    if (trashItems.length === 0) return;
    const accepted = await confirm({
      title: 'Clear All Trash?',
      message: `Permanently delete all ${trashItems.length} item(s) in Trash? This action cannot be undone.`,
      confirmLabel: 'Clear All Trash',
      cancelLabel: 'Decline',
      tone: 'danger',
    });
    if (!accepted) return;
    try {
      const res = await api.clearTrash();
      toast.success('Trash cleared', `${res.deleted} item(s) permanently deleted.`);
      setTrashOpen(false);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Clear trash failed', err instanceof Error ? err.message : undefined);
    }
  };

  const dealerName = (id: number | null) => dealers.find((d) => d.id === id)?.name ?? '—';

  const nameSuggestions = !editing ? searchProductSuggestions(name) : [];
  const inferredDefaults = !editing && nameSuggestions.length === 0 ? inferProductDefaults(name) : null;

  const applySuggestion = (s: ProductSuggestion) => {
    setName(s.name);
    if (!skuCustomized) setSku(generateSkuFromName(s.name));
    setCategory(s.category);
    setUnit(s.unit);
    if (!referenceLevel) setReferenceLevel(String(s.referenceLevel));
    setSuggestionsOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#6d857a] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by product name or SKU..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16] text-sm focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20"
            />
          </div>

          <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#e7f0eb] dark:bg-[#11221b] border border-[#d6e2dc] dark:border-[#1d362c]">
            {[
              { id: 'all', label: 'All Active' },
              { id: 'low', label: 'Low Stock', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
              { id: 'out', label: 'Out of Stock', icon: <PackageX className="w-3.5 h-3.5" /> },
              { id: 'expiring', label: 'Expiring (≤1y)', icon: <CalendarClock className="w-3.5 h-3.5" /> },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id as 'all' | 'low' | 'out' | 'expiring');
                  setPage(0);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  filter === tab.id
                    ? 'bg-forest-700 text-white shadow-sm'
                    : 'text-[#4c655a] dark:text-[#8ba89c] hover:text-[#102019] dark:hover:text-white'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {isManagerUp && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="gold" onClick={() => setScannerOpen(true)} icon={<ScanLine className="w-4 h-4" />}>
              Scan Product
            </Button>
            <Button onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
              New Product
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#647d72]">Loading products...</div>
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Package className="w-6 h-6" />}
            title="No matching products"
            description="Add your first product or adjust your search and stock filters."
            action={isManagerUp ? <Button onClick={openCreate}>Create Product</Button> : undefined}
          />
        ) : (
          <>
            {/* Mobile Product Cards (< md) — zero sideways scrolling */}
            <div className="md:hidden divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
              {products.map((p) => {
                const isOut = p.quantityOnHand === 0;
                const pct =
                  p.referenceLevel > 0 ? Math.min(100, Math.round((p.quantityOnHand / p.referenceLevel) * 100)) : 100;
                return (
                  <div key={p.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#102019] dark:text-white truncate">{p.name}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-mono text-[#647d72] dark:text-[#86a497]">{p.sku}</span>
                          {p.category && <Badge tone="neutral">{p.category}</Badge>}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold font-mono tabular-nums text-[#102019] dark:text-white">
                          {formatMoney(p.sellingPrice, currency)}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[#647d72]">
                          Cost {formatMoney(p.costPrice, currency)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold tabular-nums text-[#102019] dark:text-white">
                          {p.quantityOnHand} <span className="font-sans font-normal text-[#647d72]">{p.unit}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {p.expiryDate && (
                            <Badge tone={p.expired ? 'danger' : p.expiringSoon ? 'gold' : 'emerald'}>
                              {p.expired
                                ? 'Expired'
                                : p.expiringSoon && p.daysUntilExpiry !== null
                                ? `Exp ${p.daysUntilExpiry}d`
                                : formatDate(p.expiryDate)}
                            </Badge>
                          )}
                          {isOut ? (
                            <Badge tone="danger">Out</Badge>
                          ) : p.lowStock ? (
                            <Badge tone="gold">Low (&le;{p.lowStockThreshold})</Badge>
                          ) : (
                            <Badge tone="emerald">Healthy</Badge>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#e4eee9] dark:bg-[#172e25] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isOut ? 'bg-terracotta-500' : p.lowStock ? 'bg-gold-500' : 'bg-forest-600 dark:bg-forest-400'
                          }`}
                          style={{ width: `${Math.max(pct, isOut ? 3 : 6)}%` }}
                        />
                      </div>
                    </div>

                    {isManagerUp && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[#647d72] truncate">
                          Dealer: {dealerName(p.preferredDealerId)}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setAdjustProduct(p);
                              setDelta('');
                              setReason('');
                            }}
                            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                          >
                            Adjust
                          </Button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label="Edit"
                            className="p-2 rounded-lg border border-[#d4e1da] dark:border-[#1f392f] text-[#4f675c] dark:text-[#9cb7ab]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(p)}
                            aria-label="Delete"
                            className="p-2 rounded-lg border border-[#d4e1da] dark:border-[#1f392f] text-terracotta-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Product Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e2ece7] dark:border-[#1a3128] bg-[#f7faf8] dark:bg-[#0a1612] text-[11px] font-bold uppercase tracking-wider text-[#5a7267] dark:text-[#86a497]">
                    <th className="py-3.5 px-5">Product / SKU</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4 text-right">Cost</th>
                    <th className="py-3.5 px-4 text-right">Selling</th>
                    <th className="py-3.5 px-4">Stock Level</th>
                    <th className="py-3.5 px-4">Expiry</th>
                    <th className="py-3.5 px-4">Preferred Dealer</th>
                    {isManagerUp && <th className="py-3.5 px-5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] text-sm">
                  {products.map((p) => {
                    const isOut = p.quantityOnHand === 0;
                    const pct =
                      p.referenceLevel > 0 ? Math.min(100, Math.round((p.quantityOnHand / p.referenceLevel) * 100)) : 100;
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-forest-50/40 dark:hover:bg-forest-950/30 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-[#102019] dark:text-white">{p.name}</p>
                          <p className="text-xs font-mono text-[#647d72] dark:text-[#86a497]">{p.sku}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          {p.category ? <Badge tone="neutral">{p.category}</Badge> : <span className="text-xs text-[#7c9489]">—</span>}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4f675c] dark:text-[#9cb7ab]">
                          {formatMoney(p.costPrice, currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-[#102019] dark:text-white">
                          {formatMoney(p.sellingPrice, currency)}
                        </td>
                        <td className="py-3.5 px-4 min-w-[180px]">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-mono font-bold tabular-nums text-[#102019] dark:text-white">
                              {p.quantityOnHand}{' '}
                              <span className="font-sans font-normal text-xs text-[#647d72]">{p.unit}</span>
                            </span>
                            {isOut ? (
                              <Badge tone="danger">Out</Badge>
                            ) : p.lowStock ? (
                              <Badge tone="gold">Low (&le;{p.lowStockThreshold})</Badge>
                            ) : (
                              <Badge tone="emerald">Healthy</Badge>
                            )}
                          </div>
                          <div className="h-1.5 rounded-full bg-[#e4eee9] dark:bg-[#172e25] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isOut ? 'bg-terracotta-500' : p.lowStock ? 'bg-gold-500' : 'bg-forest-600 dark:bg-forest-400'
                              }`}
                              style={{ width: `${Math.max(pct, isOut ? 3 : 6)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {p.expiryDate ? (
                            <div className="space-y-1">
                              <p className="text-xs font-mono text-[#102019] dark:text-white">{formatDate(p.expiryDate)}</p>
                              {p.expired ? (
                                <Badge tone="danger">Expired</Badge>
                              ) : p.expiringSoon ? (
                                <Badge tone="gold">
                                  {p.daysUntilExpiry !== null ? `Exp in ${p.daysUntilExpiry}d` : 'Expiring ≤1y'}
                                </Badge>
                              ) : (
                                <Badge tone="emerald">Fresh</Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-[#7c9489]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#4f675c] dark:text-[#9cb7ab]">
                          {dealerName(p.preferredDealerId)}
                        </td>
                        {isManagerUp && (
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <IconTooltip label="Adjust Stock">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setAdjustProduct(p);
                                    setDelta('');
                                    setReason('');
                                  }}
                                  icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                                >
                                  Adjust
                                </Button>
                              </IconTooltip>
                              <IconTooltip label="Edit">
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  aria-label="Edit"
                                  className="p-2 rounded-lg text-[#4f675c] hover:text-forest-700 hover:bg-forest-50 dark:text-[#9cb7ab] dark:hover:bg-forest-950 transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              </IconTooltip>
                              <IconTooltip label="Delete">
                                <button
                                  type="button"
                                  onClick={() => handleArchive(p)}
                                  aria-label="Delete"
                                  className="p-2 rounded-lg text-[#4f675c] hover:text-terracotta-600 hover:bg-terracotta-50 dark:text-[#9cb7ab] dark:hover:bg-red-950/40 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </IconTooltip>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={totalPages} totalElements={totalElements} onChange={setPage} />
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create New Product'}
        subtitle={editing ? 'Quantity on hand can only be changed via stock movements.' : 'Opening quantity writes an automatic OPENING ledger row.'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="relative">
              <Input
                label="Product Name *"
                placeholder="Start typing e.g. Rice, Peak Milk, Paracetamol..."
                value={name}
                autoComplete="off"
                onFocus={() => !editing && setSuggestionsOpen(true)}
                onBlur={() => setTimeout(() => setSuggestionsOpen(false), 160)}
                onKeyDown={(e) => {
                  if (!suggestionsOpen || nameSuggestions.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) => (i + 1) % nameSuggestions.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) => (i - 1 + nameSuggestions.length) % nameSuggestions.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    applySuggestion(nameSuggestions[activeSuggestionIdx] ?? nameSuggestions[0]);
                  } else if (e.key === 'Escape') {
                    setSuggestionsOpen(false);
                  }
                }}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setName(nextName);
                  setActiveSuggestionIdx(0);
                  if (!editing) {
                    setSuggestionsOpen(true);
                    if (!skuCustomized) {
                      setSku(nextName.trim() ? generateSkuFromName(nextName) : '');
                    }
                  }
                }}
                error={fieldErrors.name}
                hint={!editing ? 'Smart suggestions auto-fill SKU, category & unit' : undefined}
                required
              />

              {/* Smart Autocomplete Dropdown */}
              {!editing && suggestionsOpen && nameSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-[62px] z-40 rounded-xl border border-[#bfd2c8] dark:border-[#244236] bg-white dark:bg-[#0c1a15] shadow-xl overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#f4f8f6] dark:bg-[#091511] border-b border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#5d7469] dark:text-[#8ba89c]">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-gold-500" /> Smart Suggestions
                    </span>
                    <span>Click or Enter to fill</span>
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
                    {nameSuggestions.map((s, idx) => (
                      <button
                        key={s.name}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applySuggestion(s);
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                          idx === activeSuggestionIdx
                            ? 'bg-forest-50 dark:bg-forest-950/70'
                            : 'hover:bg-forest-50/60 dark:hover:bg-forest-950/40'
                        }`}
                      >
                        <span className="font-bold text-[#0d1e17] dark:text-white truncate">{s.name}</span>
                        <span className="flex items-center gap-1 shrink-0">
                          <Badge tone="neutral">{s.category}</Badge>
                          <Badge tone="emerald">{s.unit}</Badge>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 1-click smart keyword inference chip for custom brand-new items */}
              {!editing && inferredDefaults && (!category || unit === 'piece') && (
                <button
                  type="button"
                  onClick={() => {
                    if (!category) setCategory(inferredDefaults.category);
                    if (unit === 'piece') setUnit(inferredDefaults.unit);
                  }}
                  className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gold-50 dark:bg-amber-950/50 border border-gold-300/60 dark:border-amber-700/50 text-[11px] font-bold text-gold-700 dark:text-amber-300 hover:bg-gold-100 dark:hover:bg-amber-900/50 transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  Apply suggested: {inferredDefaults.category} · {inferredDefaults.unit}
                </button>
              )}
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <Input
                  label="SKU (auto-generated or custom)"
                  placeholder="Auto-generated from name"
                  value={sku}
                  onChange={(e) => {
                    setSku(e.target.value);
                    setSkuCustomized(e.target.value.trim().length > 0);
                  }}
                  error={fieldErrors.sku}
                  hint="Auto-fills as you type, or enter your own"
                />
              </div>
              <div className="pb-6">
                <IconTooltip label="Auto-generate SKU">
                  <button
                    type="button"
                    aria-label="Auto-generate SKU"
                    onClick={() => {
                      setSku(generateSkuFromName(name || 'Item'));
                      setSkuCustomized(false);
                    }}
                    className="h-10 w-10 rounded-xl border border-[#c7d7cf] dark:border-[#244236] bg-[#f4f8f6] dark:bg-[#0a1612] text-forest-700 dark:text-forest-300 hover:border-forest-500 flex items-center justify-center transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-gold-500" />
                  </button>
                </IconTooltip>
              </div>
            </div>
            <div>
              <Input
                label="Category"
                list="smart-categories"
                placeholder="Grains & Flour, Pharmacy, Beverages..."
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="smart-categories">
                {COMMON_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <Input
                label="Unit"
                list="smart-units"
                placeholder="bag, bottle, pack, carton, piece"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
              <datalist id="smart-units">
                {COMMON_UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
            <Input label={`Cost Price (${currency}) *`} type="number" step="0.01" min="0" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} error={fieldErrors.costPrice} required />
            <Input label={`Selling Price (${currency}) *`} type="number" step="0.01" min="0" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} error={fieldErrors.sellingPrice} required />
            {!editing && (
              <Input
                label="Opening Quantity"
                type="number"
                min="0"
                value={openingQuantity}
                onChange={(e) => setOpeningQuantity(e.target.value)}
                hint="Initial stock added via OPENING movement"
              />
            )}
            <Input
              label="Full Stock Reference Level"
              type="number"
              min="0"
              placeholder="Defaults to opening quantity"
              value={referenceLevel}
              onChange={(e) => setReferenceLevel(e.target.value)}
            />
            <Input
              label="Custom Low-Stock % (optional)"
              type="number"
              step="0.01"
              min="0"
              max="100"
              placeholder={`Business default: ${settings?.defaultLowStockPct ?? 40}%`}
              value={reorderPct}
              onChange={(e) => setReorderPct(e.target.value)}
            />
            <Select label="Preferred Dealer" value={preferredDealerId} onChange={(e) => setPreferredDealerId(e.target.value)}>
              <option value="">None</option>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Input
              label="Expiration Date (optional)"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              hint="Automatic alerts start 1 year before expiration"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={Boolean(adjustProduct)}
        onClose={() => setAdjustProduct(null)}
        title={`Adjust Stock — ${adjustProduct?.name ?? ''}`}
        subtitle={`Current on hand: ${adjustProduct?.quantityOnHand ?? 0} ${adjustProduct?.unit ?? ''}`}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <Input
            label="Signed Quantity Change *"
            type="number"
            placeholder="e.g. -3 for damage, +5 for recount found"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            required
          />
          {adjustProduct && delta !== '' && !Number.isNaN(Number(delta)) && (
            <div className="p-3 rounded-xl bg-forest-50 dark:bg-forest-950/70 border border-forest-200 dark:border-forest-800 text-xs flex items-center justify-between">
              <span className="text-[#4a6258] dark:text-[#9cb7ab]">Resulting stock after adjustment:</span>
              <span
                className={`font-mono font-bold text-sm ${
                  adjustProduct.quantityOnHand + Number(delta) < 0 ? 'text-terracotta-600' : 'text-forest-800 dark:text-forest-200'
                }`}
              >
                {adjustProduct.quantityOnHand + Number(delta)} {adjustProduct.unit}
              </span>
            </div>
          )}
          <Input
            label="Reason *"
            placeholder="Damaged in storage, cycle count correction..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setAdjustProduct(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Record Adjustment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product Label OCR Scanner Modal */}
      <ProductScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        dealers={dealers}
        onCompleted={load}
      />

      {/* 30-Day Trash Bin Modal */}
      <Modal
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
        title="Trash Bin (30-Day Retention)"
        subtitle="Deleted products remain here for 30 days before automatic permanent removal."
        size="lg"
      >
        <div className="space-y-4">
          {trashItems.length === 0 ? (
            <EmptyState
              icon={<Trash2 className="w-6 h-6" />}
              title="Trash is empty"
              description="Deleted products stay here for 30 days so you can restore them or clear them anytime."
            />
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e2ece7] dark:border-[#1a3128]">
                <p className="text-xs font-semibold text-[#5d7469] dark:text-[#8ba89c]">
                  {trashItems.length} item(s) in Trash
                </p>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={handleClearTrash}
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  Clear All Trash
                </Button>
              </div>

              <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] max-h-96 overflow-y-auto rounded-xl border border-[#e2ece7] dark:border-[#1a3128]">
                {trashItems.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#0d1e17] dark:text-white truncate">{item.name}</p>
                        <Badge tone="gold">{item.daysLeftInTrash ?? 30}d left</Badge>
                      </div>
                      <p className="text-xs font-mono text-[#647d72] dark:text-[#86a497] mt-0.5">
                        {item.sku} · {item.quantityOnHand} {item.unit}
                        {item.deletedAt ? ` · Deleted ${formatDate(item.deletedAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <IconTooltip label="Restore">
                        <button
                          type="button"
                          aria-label="Restore"
                          onClick={() => handleRestore(item)}
                          className="p-2 rounded-lg text-forest-700 dark:text-emerald-400 hover:bg-forest-50 dark:hover:bg-forest-950 transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      </IconTooltip>
                      <IconTooltip label="Delete Permanently">
                        <button
                          type="button"
                          aria-label="Delete Permanently"
                          onClick={() => handleDeletePermanent(item)}
                          className="p-2 rounded-lg text-terracotta-600 dark:text-red-400 hover:bg-terracotta-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </IconTooltip>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
