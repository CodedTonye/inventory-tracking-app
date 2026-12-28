import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardList, Plus, CheckCircle2, Clock, Truck, Ban, Trash2, ChevronDown, Package } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DealerResponse, Priority, ProductResponse, TaskResponse, TaskStatus, TaskType } from '../../types/api';
import { formatDate } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, Pagination } from '../../components/ui/EmptyState';

const statusTone: Record<TaskStatus, BadgeTone> = {
  TO_DO: 'gold',
  ORDERED: 'teal',
  DONE: 'emerald',
  CANCELLED: 'neutral',
};

const priorityTone: Record<Priority, BadgeTone> = {
  HIGH: 'danger',
  MEDIUM: 'gold',
  LOW: 'neutral',
};

interface OrderProductRow {
  key: string;
  productId: number | null;
  productText: string;
  quantity: string;
}

function makeOrderRow(): OrderProductRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: null,
    productText: '',
    quantity: '1',
  };
}

/** Searchable dropdown + free-text input so users can pick a catalog product or type a custom one. */
function ProductCombobox({
  products,
  value,
  selectedId,
  onChange,
}: {
  products: ProductResponse[];
  value: string;
  selectedId: number | null;
  onChange: (productId: number | null, text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const query = value.trim().toLowerCase();
  const matches = products.filter(
    (p) => !query || p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query)
  );

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={value}
          placeholder="Select or type a product..."
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const text = e.target.value;
            const exact = products.find((p) => p.name.toLowerCase() === text.trim().toLowerCase());
            onChange(exact ? exact.id : null, text);
            setOpen(true);
          }}
          className="w-full h-10 rounded-xl border bg-white dark:bg-[#091511] pl-3.5 pr-9 text-sm text-[#102019] dark:text-[#eaf3ef] placeholder:text-[#7c9489] border-[#c7d7cf] dark:border-[#244236] focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
          required
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#647d72] hover:text-forest-700"
          aria-label="Toggle product list"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="absolute z-30 mt-1.5 w-full max-h-52 overflow-y-auto rounded-xl bg-white dark:bg-[#0c1a15] border border-[#c7d7cf] dark:border-[#244236] shadow-xl py-1">
          {matches.length > 0 ? (
            matches.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onChange(p.id, p.name);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-forest-50 dark:hover:bg-forest-950/70 transition-colors ${
                  selectedId === p.id ? 'bg-forest-50/90 dark:bg-forest-950 font-bold' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[#102019] dark:text-white font-semibold truncate">{p.name}</p>
                  <p className="text-[10px] font-mono text-[#647d72]">{p.sku}</p>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    p.quantityOnHand === 0
                      ? 'bg-terracotta-50 text-terracotta-700 dark:bg-red-950/70 dark:text-red-300'
                      : p.lowStock
                      ? 'bg-gold-50 text-gold-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-forest-50 text-forest-700 dark:bg-forest-900/70 dark:text-forest-200'
                  }`}
                >
                  {p.quantityOnHand} {p.unit}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2.5 text-xs text-[#5d7469] dark:text-[#8ba89c] flex items-center gap-2">
              <Package className="w-3.5 h-3.5 text-forest-600 shrink-0" />
              <span>
                Use custom product: <strong className="text-[#102019] dark:text-white">"{value.trim()}"</strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function TasksPage() {
  const { isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();

  const [tasks, setTasks] = useState<TaskResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [dealers, setDealers] = useState<DealerResponse[]>([]);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [type, setType] = useState<TaskType>('ORDER');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  const [dealerId, setDealerId] = useState('');
  const [orderRows, setOrderRows] = useState<OrderProductRow[]>([makeOrderRow()]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, pRes, dRes] = await Promise.all([
        api.listTasks({ status: statusFilter || undefined, page, size: 20 }),
        api.listProducts({ page: 0, size: 100 }),
        api.listDealers(),
      ]);
      setTasks(tRes.content);
      setTotalPages(tRes.page.totalPages);
      setTotalElements(tRes.page.totalElements);
      setProducts(pRes.content);
      setDealers(dRes);
    } catch (err) {
      toast.error('Failed to load tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (id: number, next: TaskStatus) => {
    try {
      await api.changeTaskStatus(id, next);
      toast.success(`Task marked ${next}`);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPriority('MEDIUM');
    setDueDate('');
    setDealerId('');
    setOrderRows([makeOrderRow()]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const dealerObj = dealers.find((d) => String(d.id) === dealerId);

      if (type === 'ORDER') {
        const validRows = orderRows.filter((r) => r.productText.trim() && Number(r.quantity) >= 1);
        if (validRows.length === 0) {
          toast.warning('Add at least one product', 'Choose or type a product and enter a quantity.');
          setSaving(false);
          return;
        }

        for (const row of validRows) {
          const qty = Number(row.quantity);
          const itemLabel = row.productText.trim();
          const rowTitle =
            validRows.length === 1 && title.trim()
              ? title.trim()
              : `${title.trim() ? `${title.trim()} — ` : 'Order '}${itemLabel}${dealerObj ? ` from ${dealerObj.name}` : ''}`.slice(
                  0,
                  255
                );
          const customNote = !row.productId ? `Custom product: ${itemLabel}` : '';
          const fullDesc = [customNote, description.trim()].filter(Boolean).join('\n') || undefined;

          await api.createTask({
            type: 'ORDER',
            title: rowTitle,
            description: fullDesc,
            priority,
            dueDate: dueDate || null,
            dealerId: dealerId ? Number(dealerId) : null,
            productId: row.productId,
            quantity: qty,
          });
        }
        toast.success(
          validRows.length === 1 ? 'Order task created' : `${validRows.length} order tasks created`,
          validRows.map((r) => `${r.productText.trim()} × ${r.quantity}`).join(', ')
        );
      } else {
        if (!title.trim()) {
          toast.warning('Title required', 'Please enter a task title.');
          setSaving(false);
          return;
        }
        const firstRow = orderRows[0];
        await api.createTask({
          type,
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          dueDate: dueDate || null,
          dealerId: dealerId ? Number(dealerId) : null,
          productId: firstRow?.productId ?? null,
          quantity: firstRow?.quantity && firstRow.productText.trim() ? Number(firstRow.quantity) : null,
        });
        toast.success('Task created');
      }

      setCreateOpen(false);
      resetForm();
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Could not create task', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#e7f0eb] dark:bg-[#11221b] border border-[#d6e2dc] dark:border-[#1d362c]">
          {(['', 'TO_DO', 'ORDERED', 'DONE', 'CANCELLED'] as (TaskStatus | '')[]).map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(0);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                statusFilter === st ? 'bg-forest-700 text-white shadow-sm' : 'text-[#4c655a] dark:text-[#8ba89c]'
              }`}
            >
              {st || 'All'}
            </button>
          ))}
        </div>

        {isManagerUp && (
          <Button
            onClick={() => {
              resetForm();
              setCreateOpen(true);
            }}
            icon={<Plus className="w-4 h-4" />}
          >
            New Task / Order
          </Button>
        )}
      </div>

      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#647d72]">Loading tasks...</div>
        ) : tasks.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="w-6 h-6" />}
            title="No tasks here"
            description="Create operational or multi-product order tasks, or generate them in one click from low-stock alerts."
            action={
              isManagerUp ? (
                <Button
                  onClick={() => {
                    resetForm();
                    setCreateOpen(true);
                  }}
                >
                  Create Task / Order
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
              {tasks.map((t) => {
                const closed = t.status === 'DONE' || t.status === 'CANCELLED';
                return (
                  <div
                    key={t.id}
                    className={`p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      t.overdue ? 'bg-terracotta-50/40 dark:bg-red-950/15' : ''
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone[t.status]}>{t.status}</Badge>
                        <Badge tone={priorityTone[t.priority]}>{t.priority}</Badge>
                        <Badge tone="forest">{t.type}</Badge>
                        {t.overdue && (
                          <Badge tone="danger">
                            <Clock className="w-3 h-3" /> Overdue
                          </Badge>
                        )}
                      </div>
                      <p
                        className={`text-sm font-bold text-[#102019] dark:text-white ${
                          closed ? 'line-through opacity-70' : ''
                        }`}
                      >
                        {t.title}
                      </p>
                      {t.description && (
                        <p className="text-xs text-[#5d7469] dark:text-[#8ba89c] whitespace-pre-line">{t.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#647d72] dark:text-[#86a497]">
                        {t.dueDate && <span>Due: {formatDate(t.dueDate)}</span>}
                        {t.quantity && (
                          <span className="font-mono font-bold text-forest-700 dark:text-forest-300">
                            Qty: {t.quantity}
                          </span>
                        )}
                      </div>
                    </div>

                    {!closed && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {t.status === 'TO_DO' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleStatusChange(t.id, 'ORDERED')}
                            icon={<Truck className="w-3.5 h-3.5" />}
                          >
                            Mark Ordered
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleStatusChange(t.id, 'DONE')}
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        >
                          Done
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleStatusChange(t.id, 'CANCELLED')}
                          icon={<Ban className="w-3.5 h-3.5" />}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <Pagination page={page} totalPages={totalPages} totalElements={totalElements} onChange={setPage} />
          </>
        )}
      </div>

      {/* Create Task / Multi-Product Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={type === 'ORDER' ? 'Create Order Task(s)' : 'Create Operational Task'}
        subtitle={
          type === 'ORDER'
            ? 'Pick from your catalog or type any product name, enter quantity beside it, and click + to add more products.'
            : 'Schedule a general, payment, or stock-count task for your team.'
        }
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="Task Type *" value={type} onChange={(e) => setType(e.target.value as TaskType)}>
              <option value="ORDER">ORDER</option>
              <option value="GENERAL">GENERAL</option>
              <option value="PAYMENT">PAYMENT</option>
              <option value="STOCK_COUNT">STOCK_COUNT</option>
            </Select>
            <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
            </Select>
            <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={type === 'ORDER' ? 'Order Label / Title (optional)' : 'Title *'}
              placeholder={type === 'ORDER' ? 'Auto-filled from products if left blank' : 'e.g. Call supplier about invoice'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required={type !== 'ORDER'}
            />
            <Select label="Dealer / Supplier (optional)" value={dealerId} onChange={(e) => setDealerId(e.target.value)}>
              <option value="">None</option>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Dynamic Product (Dropdown + Type) + Quantity beside it + Plus button */}
          {type === 'ORDER' && (
            <div className="p-4 rounded-2xl bg-[#f4f8f6] dark:bg-[#091511] border border-[#d6e2dc] dark:border-[#1d362c] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold text-[#102019] dark:text-white">
                    Products &amp; Quantities *
                  </label>
                  <p className="text-[11px] text-[#647d72] dark:text-[#86a497]">
                    Choose from the dropdown or type a product name directly
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setOrderRows((rows) => [...rows, makeOrderRow()])}
                  icon={<Plus className="w-4 h-4" />}
                  title="Add another product"
                >
                  Add Product
                </Button>
              </div>

              <div className="space-y-2.5">
                {orderRows.map((row, index) => (
                  <div key={row.key} className="grid grid-cols-12 gap-2.5 items-center">
                    <div className="col-span-7 sm:col-span-8">
                      <ProductCombobox
                        products={products}
                        value={row.productText}
                        selectedId={row.productId}
                        onChange={(pid, text) =>
                          setOrderRows((prev) =>
                            prev.map((item) =>
                              item.key === row.key ? { ...item, productId: pid, productText: text } : item
                            )
                          )
                        }
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-3">
                      <input
                        type="number"
                        min="1"
                        max="1000000"
                        placeholder="Qty"
                        aria-label={`Quantity for product ${index + 1}`}
                        value={row.quantity}
                        onChange={(e) =>
                          setOrderRows((prev) =>
                            prev.map((item) => (item.key === row.key ? { ...item, quantity: e.target.value } : item))
                          )
                        }
                        required
                        className="w-full h-10 rounded-xl border bg-white dark:bg-[#0d1b16] px-3 text-sm font-mono font-bold text-right text-[#102019] dark:text-[#eaf3ef] border-[#c7d7cf] dark:border-[#244236] focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1">
                      {index === orderRows.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setOrderRows((rows) => [...rows, makeOrderRow()])}
                          className="w-9 h-9 rounded-xl bg-forest-700 hover:bg-forest-600 text-white flex items-center justify-center shadow-sm transition-colors"
                          title="Add more products"
                          aria-label="Add more products"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setOrderRows((rows) => rows.filter((item) => item.key !== row.key))}
                          className="w-9 h-9 rounded-xl text-[#6d857a] hover:text-terracotta-600 hover:bg-terracotta-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors"
                          title="Remove row"
                          aria-label="Remove product row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <Textarea
            label="Notes / Description"
            placeholder="Delivery instructions or additional context..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {type === 'ORDER' && orderRows.length > 1
                ? `Create ${orderRows.length} Order Tasks`
                : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
