import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, AlertTriangle, PackageX, ClipboardPlus, Check, CalendarClock, CalendarX } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { NotificationResponse } from '../../types/api';
import { formatDateTime } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, Pagination } from '../../components/ui/EmptyState';

export function AlertsPage() {
  const { isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();

  const [alerts, setAlerts] = useState<NotificationResponse[]>([]);
  const [unseenOnly, setUnseenOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listNotifications({ unseenOnly, page, size: 20 });
      setAlerts(res.content);
      setTotalPages(res.page.totalPages);
      setTotalElements(res.page.totalElements);
    } catch (err) {
      toast.error('Failed to load alerts', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [unseenOnly, page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const markSeen = async (id: number) => {
    try {
      await api.markNotificationSeen(id);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Failed to update alert', err instanceof Error ? err.message : undefined);
    }
  };

  const markAll = async () => {
    try {
      const res = await api.markAllNotificationsSeen();
      toast.success('All caught up', `${res.updated} alert(s) marked seen.`);
      await Promise.all([load(), refreshMeta()]);
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : undefined);
    }
  };

  const createTask = async (productId: number) => {
    try {
      const task = await api.createOrderTaskFromProduct(productId);
      toast.success('Order task created', `"${task.title}" added to Tasks.`);
      await refreshMeta();
    } catch (err) {
      toast.error('Could not create order task', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#e7f0eb] dark:bg-[#11221b] border border-[#d6e2dc] dark:border-[#1d362c]">
          <button
            type="button"
            onClick={() => {
              setUnseenOnly(false);
              setPage(0);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              !unseenOnly ? 'bg-forest-700 text-white shadow-sm' : 'text-[#4c655a] dark:text-[#8ba89c]'
            }`}
          >
            All Alerts
          </button>
          <button
            type="button"
            onClick={() => {
              setUnseenOnly(true);
              setPage(0);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              unseenOnly ? 'bg-forest-700 text-white shadow-sm' : 'text-[#4c655a] dark:text-[#8ba89c]'
            }`}
          >
            Unseen Only
          </button>
        </div>

        <Button variant="secondary" onClick={markAll} icon={<CheckCheck className="w-4 h-4" />}>
          Mark All Seen
        </Button>
      </div>

      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#647d72]">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6" />}
            title="No alerts to display"
            description="Low-stock thresholds and 1-year product expiration alerts appear here automatically."
          />
        ) : (
          <>
            <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
              {alerts.map((n) => {
                const isDanger = n.type === 'OUT_OF_STOCK' || n.type === 'EXPIRED';
                const icon =
                  n.type === 'OUT_OF_STOCK' ? (
                    <PackageX className="w-5 h-5" />
                  ) : n.type === 'EXPIRED' ? (
                    <CalendarX className="w-5 h-5" />
                  ) : n.type === 'EXPIRING_SOON' ? (
                    <CalendarClock className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  );
                return (
                  <div
                    key={n.id}
                    className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      !n.seen ? 'bg-forest-50/60 dark:bg-forest-950/40' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 ${
                          isDanger
                            ? 'bg-terracotta-100 text-terracotta-700 dark:bg-red-950/70 dark:text-red-300'
                            : 'bg-gold-100 text-gold-700 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge tone={isDanger ? 'danger' : 'gold'}>{n.type.replace(/_/g, ' ')}</Badge>
                          {!n.seen && <span className="w-2 h-2 rounded-full bg-forest-600" />}
                          <span className="text-[11px] text-[#647d72]">{formatDateTime(n.createdAt)}</span>
                        </div>
                        <p className="text-sm font-semibold text-[#102019] dark:text-white mt-1">{n.message}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isManagerUp && n.productId && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => createTask(n.productId!)}
                          icon={<ClipboardPlus className="w-3.5 h-3.5" />}
                        >
                          Order Task
                        </Button>
                      )}
                      {!n.seen && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => markSeen(n.id)}
                          icon={<Check className="w-3.5 h-3.5" />}
                        >
                          Mark Seen
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <Pagination page={page} totalPages={totalPages} totalElements={totalElements} onChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
