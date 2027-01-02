import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Phone, Mail, MapPin, Edit3, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { DealerRequest, DealerResponse } from '../../types/api';
import { formatMoney } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconTooltip } from '../../components/ui/IconTooltip';

export function DealersPage() {
  const { settings, isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const currency = settings?.currency ?? 'NGN';

  const [dealers, setDealers] = useState<DealerResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DealerResponse | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setDealers(await api.listDealers());
    } catch (err) {
      toast.error('Failed to load dealers', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setPaymentTerms('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (d: DealerResponse) => {
    setEditing(d);
    setName(d.name);
    setPhone(d.phone ?? '');
    setEmail(d.email ?? '');
    setAddress(d.address ?? '');
    setPaymentTerms(d.paymentTerms ?? '');
    setNotes(d.notes ?? '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body: DealerRequest = { name, phone, email: email || undefined, address, paymentTerms, notes };
    try {
      if (editing) {
        await api.updateDealer(editing.id, body);
        toast.success('Dealer updated');
      } else {
        await api.createDealer(body);
        toast.success('Dealer created');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error('Save failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (d: DealerResponse) => {
    const accepted = await confirm({
      title: 'Archive Dealer?',
      message: `Archive "${d.name}"? Existing purchase history and balances will be preserved.`,
      confirmLabel: 'Archive Dealer',
      cancelLabel: 'Decline',
      tone: 'warning',
    });
    if (!accepted) return;
    try {
      await api.archiveDealer(d.id);
      toast.success('Dealer archived');
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Archive failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-[#5d7469] dark:text-[#8ba89c]">
          Manage your wholesale suppliers, payment terms, and live payable balances.
        </p>
        {isManagerUp && (
          <Button onClick={openNew} icon={<Plus className="w-4 h-4" />}>
            New Dealer
          </Button>
        )}
      </div>

      {loading ? (
        <div className="card-surface p-12 text-center text-sm text-[#647d72]">Loading dealers...</div>
      ) : dealers.length === 0 ? (
        <div className="card-surface">
          <EmptyState
            icon={<Building2 className="w-6 h-6" />}
            title="No dealers added yet"
            description="Add suppliers so you can assign preferred dealers to products and create purchase orders."
            action={isManagerUp ? <Button onClick={openNew}>Add First Dealer</Button> : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {dealers.map((d) => (
            <div key={d.id} className="card-surface p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[#102019] dark:text-white">{d.name}</h3>
                    {d.paymentTerms && <Badge tone="forest" className="mt-1">{d.paymentTerms}</Badge>}
                  </div>
                  {isManagerUp && (
                    <div className="flex items-center gap-1">
                      <IconTooltip label="Edit">
                        <button
                          type="button"
                          aria-label="Edit"
                          onClick={() => openEdit(d)}
                          className="p-1.5 rounded-lg text-[#5d7469] hover:text-forest-700 hover:bg-forest-50 dark:hover:bg-forest-950 transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </IconTooltip>
                      <IconTooltip label="Delete">
                        <button
                          type="button"
                          aria-label="Delete"
                          onClick={() => handleArchive(d)}
                          className="p-1.5 rounded-lg text-[#5d7469] hover:text-terracotta-600 hover:bg-terracotta-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </IconTooltip>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 text-xs text-[#4f675c] dark:text-[#9cb7ab]">
                  {d.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-forest-600 dark:text-forest-400" />
                      {d.phone}
                    </p>
                  )}
                  {d.email && (
                    <p className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-forest-600 dark:text-forest-400" />
                      {d.email}
                    </p>
                  )}
                  {d.address && (
                    <p className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-forest-600 dark:text-forest-400 shrink-0" />
                      <span className="truncate">{d.address}</span>
                    </p>
                  )}
                  {d.notes && <p className="pt-1 text-[11px] italic opacity-80">{d.notes}</p>}
                </div>
              </div>

              <div className="pt-3 border-t border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#5d7469] dark:text-[#8ba89c]">Outstanding Balance</span>
                {d.outstandingBalance > 0 ? (
                  <span className="text-sm font-extrabold font-mono text-gold-700 dark:text-amber-300">
                    {formatMoney(d.outstandingBalance, currency)}
                  </span>
                ) : (
                  <Badge tone="emerald">Settled</Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit ${editing.name}` : 'New Dealer'}>
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Dealer / Supplier Name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Input label="Payment Terms" placeholder="Net 14, Net 30, Cash on delivery" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
          <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create Dealer'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
