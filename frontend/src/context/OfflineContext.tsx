import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  WifiOff,
  RefreshCw,
  Trash2,
  FileDown,
  AlertTriangle,
  Clock,
  Share,
  PlusSquare,
  Smartphone,
} from 'lucide-react';
import { api, ApiError, getToken } from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useConfirm } from './ConfirmContext';
import { PaymentMethod, ProductResponse, SaleRequest, SaleResponse } from '../types/api';
import {
  applyOfflineStockDeduction,
  enqueueOfflineSale,
  getScopeFromJwt,
  listOfflineSales,
  PendingOfflineSale,
  pendingToSaleResponse,
  removeOfflineSale,
  updateOfflineSale,
} from '../utils/offlineDb';
import { generateDemoReceiptPdf } from '../utils/demoPdf';
import { formatDateTime, formatMoney } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface QueueSaleInput {
  idempotencyKey: string;
  payload: SaleRequest;
  displayItems: {
    productId: number;
    productName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
  }[];
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  paymentMethod: PaymentMethod | null;
}

interface OfflineContextValue {
  isOnline: boolean;
  syncing: boolean;
  pendingSales: PendingOfflineSale[];
  pendingCount: number;
  failedCount: number;
  canInstall: boolean;
  isIosInstallable: boolean;
  isInstalled: boolean;
  triggerInstall: () => Promise<void>;
  openQueueModal: () => void;
  queueOfflineSale: (input: QueueSaleInput) => Promise<SaleResponse>;
  syncNow: (silent?: boolean) => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const { user, settings, demo, refreshMeta } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSales, setPendingSales] = useState<PendingOfflineSale[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [queueModalOpen, setQueueModalOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const isIosInstallable = useMemo(() => !isInstalled && detectIosSafari(), [isInstalled]);

  const syncingRef = useRef(false);
  const currency = settings?.currency ?? 'NGN';

  const activeBusinessId = useMemo(() => {
    if (demo || !user) return null;
    if (settings?.id) return settings.id;
    return getScopeFromJwt(getToken())?.businessId ?? null;
  }, [demo, user, settings?.id]);

  const refreshQueue = useCallback(async () => {
    if (!activeBusinessId) {
      setPendingSales([]);
      return;
    }
    const rows = await listOfflineSales(activeBusinessId);
    setPendingSales(rows);
  }, [activeBusinessId]);

  useEffect(() => {
    void refreshQueue();
  }, [refreshQueue]);

  useEffect(() => {
    const onQueueChange = () => void refreshQueue();
    window.addEventListener('inventory:offline-queue-changed', onQueueChange);
    return () => window.removeEventListener('inventory:offline-queue-changed', onQueueChange);
  }, [refreshQueue]);

  // Capture Android/Desktop PWA install prompt
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast.success('App installed', 'Inventory App is now on your home screen.');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [toast]);

  const triggerInstall = useCallback(async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
      }
      return;
    }
    if (isIosInstallable) {
      setIosGuideOpen(true);
    }
  }, [installPrompt, isIosInstallable]);

  const syncNow = useCallback(
    async (silent = false) => {
      if (demo || !activeBusinessId || !navigator.onLine || syncingRef.current) return;
      const queued = await listOfflineSales(activeBusinessId);
      const toSync = silent ? queued.filter((q) => q.status === 'PENDING') : queued;
      if (toSync.length === 0) return;

      syncingRef.current = true;
      setSyncing(true);
      let syncedCount = 0;
      let failedCountLocal = 0;

      try {
        for (const item of toSync) {
          try {
            await api.checkout(item.payload, item.idempotencyKey);
            await removeOfflineSale(item.idempotencyKey);
            syncedCount++;
          } catch (err) {
            // Transient network drop, expired session (401), or temporary 5xx: keep PENDING for next retry
            if (err instanceof ApiError && (err.status === 0 || err.status === 401 || err.status >= 500)) {
              break;
            }
            failedCountLocal++;
            const msg = err instanceof Error ? err.message : 'Server rejected this sale';
            await updateOfflineSale(item.idempotencyKey, { status: 'FAILED', lastError: msg });
          }
        }
        await refreshQueue();
        if (syncedCount > 0) {
          await refreshMeta();
          window.dispatchEvent(new Event('inventory:offline-synced'));
          toast.success(
            `Synced ${syncedCount} offline sale${syncedCount === 1 ? '' : 's'}`,
            'Stock levels and receipts are now up to date on the server.'
          );
        }
        if (failedCountLocal > 0 && !silent) {
          toast.warning(
            `${failedCountLocal} sale(s) need review`,
            'Open the Offline Queue to inspect stock conflicts or retry.'
          );
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [demo, activeBusinessId, refreshQueue, refreshMeta, toast]
  );

  // Listen for browser online/offline transitions & auto-sync when back online
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void syncNow(true);
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncNow]);

  // Trigger one quiet background sync check when coming online or signing in with pending sales
  const hasPending = pendingSales.some((p) => p.status === 'PENDING');
  useEffect(() => {
    if (isOnline && activeBusinessId && hasPending) {
      const timer = window.setTimeout(() => void syncNow(true), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline, activeBusinessId, hasPending, syncNow]);

  const queueOfflineSale = useCallback(
    async (input: QueueSaleInput): Promise<SaleResponse> => {
      const scopeInfo = getScopeFromJwt(getToken());
      const businessId = activeBusinessId ?? scopeInfo?.businessId;
      const userId = user?.id ?? scopeInfo?.userId;
      if (!businessId || !userId) {
        throw new Error('Sign in once while online before recording offline sales.');
      }

      const shortCode = String(Date.now()).slice(-5);
      const record: PendingOfflineSale = {
        idempotencyKey: input.idempotencyKey,
        businessId,
        userId,
        localReceiptNo: `OFF-${shortCode}`,
        createdAt: new Date().toISOString(),
        payload: input.payload,
        displayItems: input.displayItems,
        subtotal: input.subtotal,
        discount: input.discount,
        total: input.total,
        amountPaid: input.amountPaid,
        paymentMethod: input.paymentMethod,
        status: 'PENDING',
        lastError: null,
      };

      await enqueueOfflineSale(record);
      await applyOfflineStockDeduction(
        `biz:${businessId}`,
        input.displayItems.map((i) => ({ productId: i.productId, quantity: i.quantity }))
      );
      await refreshQueue();
      return pendingToSaleResponse(record);
    },
    [activeBusinessId, user?.id, refreshQueue]
  );

  const handleDiscard = async (item: PendingOfflineSale) => {
    const accepted = await confirm({
      title: 'Discard Offline Sale?',
      message: `Remove queued sale ${item.localReceiptNo} (${formatMoney(item.total, currency)}) without syncing it to the server?`,
      confirmLabel: 'Discard Sale',
      cancelLabel: 'Decline',
      tone: 'danger',
    });
    if (!accepted) return;
    await removeOfflineSale(item.idempotencyKey);
    toast.info('Offline sale discarded', `${item.localReceiptNo} was removed from this device.`);
  };

  const handleDownloadOfflineReceipt = (item: PendingOfflineSale) => {
    const fallbackSettings = settings ?? {
      id: item.businessId,
      name: 'Inventory App',
      currency: 'NGN',
      timezone: 'Africa/Lagos',
      defaultLowStockPct: 40,
    };
    const fakeProducts: ProductResponse[] = item.displayItems.map((d) => ({
      id: d.productId,
      sku: '',
      name: d.productName,
      unit: d.unit,
      category: null,
      costPrice: 0,
      sellingPrice: d.unitPrice,
      quantityOnHand: 0,
      referenceLevel: 0,
      reorderPct: null,
      lowStockThreshold: 0,
      lowStock: false,
      preferredDealerId: null,
      expiryDate: null,
      expiringSoon: false,
      expired: false,
      daysUntilExpiry: null,
      active: true,
    }));
    generateDemoReceiptPdf(fallbackSettings, pendingToSaleResponse(item), fakeProducts);
  };

  const pendingCount = pendingSales.filter((s) => s.status === 'PENDING').length;
  const failedCount = pendingSales.filter((s) => s.status === 'FAILED').length;

  const value = useMemo<OfflineContextValue>(
    () => ({
      isOnline,
      syncing,
      pendingSales,
      pendingCount,
      failedCount,
      canInstall: Boolean(installPrompt),
      isIosInstallable,
      isInstalled,
      triggerInstall,
      openQueueModal: () => setQueueModalOpen(true),
      queueOfflineSale,
      syncNow,
    }),
    [
      isOnline,
      syncing,
      pendingSales,
      pendingCount,
      failedCount,
      installPrompt,
      isIosInstallable,
      isInstalled,
      triggerInstall,
      queueOfflineSale,
      syncNow,
    ]
  );

  return (
    <OfflineContext.Provider value={value}>
      {children}

      {/* Offline Sales Queue Modal */}
      <Modal
        open={queueModalOpen}
        onClose={() => setQueueModalOpen(false)}
        title="Offline Sales Queue"
        subtitle="Sales recorded while offline sync automatically once internet returns."
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e2ece7] dark:border-[#1a3128]">
            <div className="flex items-center gap-2 text-xs">
              {isOnline ? (
                <Badge tone="emerald">Online</Badge>
              ) : (
                <Badge tone="gold">
                  <WifiOff className="w-3 h-3" /> Offline
                </Badge>
              )}
              <span className="text-[#5d7469] dark:text-[#8ba89c]">
                {pendingSales.length} sale{pendingSales.length === 1 ? '' : 's'} stored on this device
              </span>
            </div>
            <Button
              size="sm"
              loading={syncing}
              disabled={!isOnline || pendingSales.length === 0}
              onClick={() => void syncNow(false)}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Sync All Now
            </Button>
          </div>

          {pendingSales.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#647d72]">
              All sales are synced with the server.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {pendingSales.map((item) => (
                <div
                  key={item.idempotencyKey}
                  className="p-3.5 rounded-xl border border-[#d6e2dc] dark:border-[#1f392f] bg-[#f7faf8] dark:bg-[#0a1612] space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-forest-800 dark:text-forest-300">
                          {item.localReceiptNo}
                        </span>
                        {item.status === 'FAILED' ? (
                          <Badge tone="danger">
                            <AlertTriangle className="w-3 h-3" /> Sync Conflict
                          </Badge>
                        ) : (
                          <Badge tone="gold">
                            <Clock className="w-3 h-3" /> Waiting to Sync
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-[#5d7469] dark:text-[#8ba89c] mt-0.5">
                        {item.payload.customerName || 'Walk-in Customer'} · {formatDateTime(item.createdAt)} ·{' '}
                        {item.displayItems.map((d) => `${d.quantity}× ${d.productName}`).join(', ')}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-extrabold text-[#102019] dark:text-white tabular-nums">
                      {formatMoney(item.total, currency)}
                    </span>
                  </div>

                  {item.lastError && (
                    <p className="text-xs font-medium text-terracotta-700 dark:text-red-300 bg-terracotta-50 dark:bg-red-950/40 px-2.5 py-1.5 rounded-lg">
                      {item.lastError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDownloadOfflineReceipt(item)}
                      icon={<FileDown className="w-3.5 h-3.5" />}
                    >
                      Receipt PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDiscard(item)}
                      icon={<Trash2 className="w-3.5 h-3.5 text-terracotta-600" />}
                    >
                      Discard
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* iPhone / iPad Add to Home Screen Guide */}
      <Modal
        open={iosGuideOpen}
        onClose={() => setIosGuideOpen(false)}
        title="Install Inventory App on iPhone"
        subtitle="Add to your home screen for full-screen & offline access."
      >
        <div className="space-y-4 text-xs sm:text-sm text-[#324a40] dark:text-[#b4cdc2]">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] border border-[#dce8e2] dark:border-[#1c352b]">
            <Share className="w-5 h-5 text-forest-700 dark:text-forest-300 shrink-0 mt-0.5" />
            <p>
              <strong>1. Tap the Share button</strong> at the bottom of Safari (the square icon with an upward arrow).
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] border border-[#dce8e2] dark:border-[#1c352b]">
            <PlusSquare className="w-5 h-5 text-gold-600 dark:text-gold-400 shrink-0 mt-0.5" />
            <p>
              <strong>2. Scroll down and tap "Add to Home Screen"</strong>, then tap <strong>Add</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#647d72]">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>Once added, open Inventory App from your home screen to use it full-screen even offline.</span>
          </div>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setIosGuideOpen(false)}>Got It</Button>
          </div>
        </div>
      </Modal>
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error('useOffline must be used inside OfflineProvider');
  return ctx;
}
