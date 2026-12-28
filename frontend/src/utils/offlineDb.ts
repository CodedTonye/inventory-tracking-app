import { PaymentMethod, ProductResponse, SaleRequest, SaleResponse } from '../types/api';

const DB_NAME = 'inventory-app-offline-v1';
const DB_VERSION = 1;
const CACHE_STORE = 'cache';
const QUEUE_STORE = 'pendingSales';

export interface CachedEntry<T = unknown> {
  key: string; // `${scope}:${endpointKey}`
  scope: string; // `biz:${businessId}`
  value: T;
  updatedAt: number;
}

export interface PendingOfflineSale {
  idempotencyKey: string;
  businessId: number;
  userId: number;
  localReceiptNo: string;
  createdAt: string;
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
  status: 'PENDING' | 'FAILED';
  lastError: string | null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          const store = db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
          store.createIndex('by_scope', 'scope', { unique: false });
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          const store = db.createObjectStore(QUEUE_STORE, { keyPath: 'idempotencyKey' });
          store.createIndex('by_business', 'businessId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error ?? new Error('Failed to open offline DB'));
      };
    });
  }
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

/** Extracts tenant scope (`biz:<businessId>`) from the stored JWT payload without verifying signature. */
export function getScopeFromJwt(token: string | null): { scope: string; businessId: number; userId: number } | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='));
    const claims = JSON.parse(json) as { sub?: string; businessId?: number };
    const businessId = Number(claims.businessId);
    const userId = Number(claims.sub);
    if (!Number.isFinite(businessId) || businessId <= 0 || !Number.isFinite(userId) || userId <= 0) {
      return null;
    }
    return { scope: `biz:${businessId}`, businessId, userId };
  } catch {
    return null;
  }
}

export async function setCached<T>(scope: string, endpointKey: string, value: T): Promise<void> {
  try {
    const entry: CachedEntry<T> = {
      key: `${scope}:${endpointKey}`,
      scope,
      value,
      updatedAt: Date.now(),
    };
    await runTx(CACHE_STORE, 'readwrite', (store) => store.put(entry));
  } catch {
    // Ignore storage quota or private-mode IndexedDB errors
  }
}

export async function getCached<T>(scope: string, endpointKey: string): Promise<T | null> {
  try {
    const entry = await runTx<CachedEntry<T> | undefined>(CACHE_STORE, 'readonly', (store) =>
      store.get(`${scope}:${endpointKey}`)
    );
    return entry ? entry.value : null;
  } catch {
    return null;
  }
}

/** Clears read-cache entries for a tenant (e.g. on logout). Queued offline sales stay scoped by businessId. */
export async function clearScopeCache(scope: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      const idx = tx.objectStore(CACHE_STORE).index('by_scope');
      const req = idx.openKeyCursor(IDBKeyRange.only(scope));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          tx.objectStore(CACHE_STORE).delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function enqueueOfflineSale(sale: PendingOfflineSale): Promise<void> {
  await runTx(QUEUE_STORE, 'readwrite', (store) => store.put(sale));
  window.dispatchEvent(new Event('inventory:offline-queue-changed'));
}

export async function listOfflineSales(businessId: number): Promise<PendingOfflineSale[]> {
  try {
    const db = await openDb();
    return await new Promise<PendingOfflineSale[]>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const idx = tx.objectStore(QUEUE_STORE).index('by_business');
      const req = idx.getAll(IDBKeyRange.only(businessId));
      req.onsuccess = () => {
        const rows = (req.result as PendingOfflineSale[]) ?? [];
        rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function updateOfflineSale(
  idempotencyKey: string,
  patch: Partial<Pick<PendingOfflineSale, 'status' | 'lastError'>>
): Promise<void> {
  const existing = await runTx<PendingOfflineSale | undefined>(QUEUE_STORE, 'readonly', (store) =>
    store.get(idempotencyKey)
  );
  if (!existing) return;
  await runTx(QUEUE_STORE, 'readwrite', (store) => store.put({ ...existing, ...patch }));
  window.dispatchEvent(new Event('inventory:offline-queue-changed'));
}

export async function removeOfflineSale(idempotencyKey: string): Promise<void> {
  await runTx(QUEUE_STORE, 'readwrite', (store) => store.delete(idempotencyKey));
  window.dispatchEvent(new Event('inventory:offline-queue-changed'));
}

/** Locally decrements cached product quantities after an offline sale so the cashier sees accurate stock. */
export async function applyOfflineStockDeduction(
  scope: string,
  deductions: { productId: number; quantity: number }[]
): Promise<void> {
  try {
    const map = new Map<number, number>();
    for (const d of deductions) {
      map.set(d.productId, (map.get(d.productId) ?? 0) + d.quantity);
    }
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      const store = tx.objectStore(CACHE_STORE);
      const idx = store.index('by_scope');
      const req = idx.openCursor(IDBKeyRange.only(scope));
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const entry = cursor.value as CachedEntry<unknown>;
        if (entry.key.includes(':/api/products')) {
          const val = entry.value as { content?: ProductResponse[] } | ProductResponse[];
          if (Array.isArray(val)) {
            const updated = val.map((p) => {
              const dec = map.get(p.id);
              return dec ? { ...p, quantityOnHand: Math.max(0, p.quantityOnHand - dec) } : p;
            });
            cursor.update({ ...entry, value: updated, updatedAt: Date.now() });
          } else if (val && Array.isArray(val.content)) {
            const updated = val.content.map((p) => {
              const dec = map.get(p.id);
              return dec ? { ...p, quantityOnHand: Math.max(0, p.quantityOnHand - dec) } : p;
            });
            cursor.update({ ...entry, value: { ...val, content: updated }, updatedAt: Date.now() });
          }
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

/** Converts a queued offline sale into a SaleResponse shape so UI banners & offline PDF receipts work seamlessly. */
export function pendingToSaleResponse(q: PendingOfflineSale): SaleResponse {
  return {
    id: -Date.parse(q.createdAt) || -Date.now(),
    receiptNo: q.localReceiptNo,
    customerName: q.payload.customerName ?? null,
    status: 'COMPLETED',
    discount: q.discount,
    total: q.total,
    amountPaid: q.amountPaid,
    refundedAmount: 0,
    balance: Math.max(0, q.total - q.amountPaid),
    voidReason: null,
    soldAt: q.createdAt,
    items: q.displayItems.map((item, idx) => ({
      id: idx + 1,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      qtyReturned: 0,
      unitPrice: item.unitPrice,
      lineTotal: item.unitPrice * item.quantity,
    })),
    payments:
      q.amountPaid > 0 && q.paymentMethod
        ? [{ id: 1, amount: q.amountPaid, method: q.paymentMethod, paidAt: q.createdAt }]
        : [],
  };
}
