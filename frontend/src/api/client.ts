import {
  AdjustmentRequest,
  AdminFeedbackResponse,
  AuthResponse,
  BusinessAnalysisResponse,
  DashboardResponse,
  DealerRequest,
  DealerResponse,
  FeedbackRequest,
  FeedbackResponse,
  FeedbackStatus,
  MovementResponse,
  MovementType,
  NotificationResponse,
  PageResponse,
  PaymentRequest,
  ProblemDetail,
  ProductRequest,
  ProductResponse,
  PurchaseRequest,
  PurchaseResponse,
  PurchaseStatus,
  PurchaseSummary,
  ReceivablePurchaseResponse,
  ReceiveRequest,
  ReturnRequest,
  Role,
  SaleRequest,
  SaleResponse,
  SaleStatus,
  SaleSummary,
  SalesReportResponse,
  SettingsResponse,
  TaskRequest,
  TaskResponse,
  TaskStatus,
  UserResponse,
} from '../types/api';
import { demoStore } from './demoStore';
import {
  generateDemoInventoryPdf,
  generateDemoMovementsPdf,
  generateDemoReceiptPdf,
} from '../utils/demoPdf';
import { downloadBlob } from '../utils/format';
import { getCached, getScopeFromJwt, setCached } from '../utils/offlineDb';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const TOKEN_KEY = 'verdant-token';
const DEMO_KEY = 'verdant-demo-mode';
const REQUEST_TIMEOUT_MS = 25_000;
const DOWNLOAD_TIMEOUT_MS = 45_000;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string>;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, errors?: Record<string, string>, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isDemoMode(): boolean {
  return localStorage.getItem(DEMO_KEY) === 'true';
}

export function setDemoMode(enabled: boolean) {
  if (enabled) {
    localStorage.setItem(DEMO_KEY, 'true');
  } else {
    localStorage.removeItem(DEMO_KEY);
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const q = sp.toString();
  return q ? `?${q}` : '';
}

async function request<T>(
  method: string,
  path: string,
  options?: { body?: unknown; headers?: Record<string, string>; rawText?: boolean; skipOfflineCache?: boolean }
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { ...(options?.headers ?? {}) };
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const cacheableGet =
    method === 'GET' && !options?.rawText && !options?.skipOfflineCache && !path.startsWith('/api/admin/');
  const scopeInfo = cacheableGet ? getScopeFromJwt(token) : null;

  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${API_BASE}${path}`,
      {
        method,
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      },
      REQUEST_TIMEOUT_MS
    );
  } catch (err) {
    if (scopeInfo) {
      const cached = await getCached<T>(scopeInfo.scope, path);
      if (cached !== null) {
        return cached;
      }
    }
    const timedOut = err instanceof DOMException && err.name === 'AbortError';
    throw new ApiError(
      timedOut
        ? 'The server took too long to respond. Please check your connection and try again.'
        : 'You appear to be offline and no cached copy is available for this view yet.',
      0
    );
  }

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/api/auth/')) {
      setToken(null);
      window.dispatchEvent(new Event('inventory:unauthorized'));
    }
    const retryAfter = res.headers.get('Retry-After');
    let detail = `Request failed (${res.status})`;
    let fieldErrors: Record<string, string> | undefined;
    try {
      const pd = (await res.json()) as ProblemDetail;
      if (pd.detail) detail = pd.detail;
      else if (pd.title) detail = pd.title;
      fieldErrors = pd.errors;
    } catch {
      // keep fallback detail
    }
    throw new ApiError(detail, res.status, fieldErrors, retryAfter ? Number(retryAfter) : undefined);
  }

  if (options?.rawText) {
    return (await res.text()) as T;
  }
  const data = (await res.json()) as T;
  if (scopeInfo) {
    void setCached(scopeInfo.scope, path, data);
  }
  return data;
}

async function requestBlob(method: string, path: string): Promise<Blob> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(`${API_BASE}${path}`, { method, headers }, DOWNLOAD_TIMEOUT_MS);
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'AbortError';
    throw new ApiError(
      timedOut
        ? 'Download timed out. Please try again.'
        : 'Cannot reach the server right now. Check your internet connection or try Interactive Demo Mode.',
      0
    );
  }

  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event('inventory:unauthorized'));
    }
    let detail = `Download failed (${res.status})`;
    try {
      const pd = (await res.json()) as ProblemDetail;
      if (pd.detail) detail = pd.detail;
      else if (pd.title) detail = pd.title;
    } catch {
      // keep fallback detail
    }
    throw new ApiError(detail, res.status);
  }
  return await res.blob();
}

function demoWrap<T>(fn: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    try {
      resolve(fn());
    } catch (e) {
      reject(new ApiError(e instanceof Error ? e.message : 'Demo error', 422));
    }
  });
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<AuthResponse>('POST', '/api/auth/login', { body: { email, password } }),
  register: (payload: {
    businessName: string;
    currency: string;
    timezone: string;
    ownerName: string;
    email: string;
    password: string;
  }) => request<AuthResponse>('POST', '/api/auth/register', { body: payload }),

  // Users & Settings
  me: () => (isDemoMode() ? demoWrap(() => demoStore.getCurrentUser()) : request<UserResponse>('GET', '/api/users/me')),
  listUsers: () => (isDemoMode() ? demoWrap(() => demoStore.listUsers()) : request<UserResponse[]>('GET', '/api/users')),
  createUser: (body: { name: string; email: string; password: string; role: Role }) =>
    isDemoMode() ? demoWrap(() => demoStore.createUser(body)) : request<UserResponse>('POST', '/api/users', { body }),
  updateUser: (id: number, body: { name: string; role: Role; active: boolean }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.updateUser(id, body))
      : request<UserResponse>('PUT', `/api/users/${id}`, { body }),
  changePassword: (currentPassword: string, newPassword: string) =>
    isDemoMode()
      ? demoWrap(() => undefined)
      : request<void>('PUT', '/api/users/me/password', { body: { currentPassword, newPassword } }),

  getSettings: () =>
    isDemoMode() ? demoWrap(() => demoStore.getSettings()) : request<SettingsResponse>('GET', '/api/settings'),
  updateSettings: (body: { name: string; currency: string; timezone: string; defaultLowStockPct: number }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.updateSettings(body))
      : request<SettingsResponse>('PUT', '/api/settings', { body }),

  // Dashboard
  getDashboard: () =>
    isDemoMode() ? demoWrap(() => demoStore.getDashboard()) : request<DashboardResponse>('GET', '/api/dashboard'),

  // Products
  listProducts: (params?: { q?: string; page?: number; size?: number; sort?: string }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.listProducts(params?.q, params?.page, params?.size))
      : request<PageResponse<ProductResponse>>('GET', `/api/products${buildQuery(params ?? {})}`),
  listLowStock: () =>
    isDemoMode() ? demoWrap(() => demoStore.listLowStock()) : request<ProductResponse[]>('GET', '/api/products/low-stock'),
  listExpiringProducts: () =>
    isDemoMode()
      ? demoWrap(() => demoStore.listExpiringProducts())
      : request<ProductResponse[]>('GET', '/api/products/expiring'),
  listTrashedProducts: () =>
    isDemoMode()
      ? demoWrap(() => demoStore.listTrash())
      : request<ProductResponse[]>('GET', '/api/products/trash'),
  createProduct: (body: ProductRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.createProduct(body))
      : request<ProductResponse>('POST', '/api/products', { body }),
  updateProduct: (id: number, body: ProductRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.updateProduct(id, body))
      : request<ProductResponse>('PUT', `/api/products/${id}`, { body }),
  archiveProduct: (id: number) =>
    isDemoMode() ? demoWrap(() => demoStore.archiveProduct(id)) : request<void>('DELETE', `/api/products/${id}`),
  restoreProduct: (id: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.restoreProduct(id))
      : request<ProductResponse>('POST', `/api/products/${id}/restore`),
  deleteFromTrash: (id: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.deleteFromTrash(id))
      : request<void>('DELETE', `/api/products/trash/${id}`),
  clearTrash: () =>
    isDemoMode()
      ? demoWrap(() => ({ deleted: demoStore.clearTrash() }))
      : request<{ deleted: number }>('DELETE', '/api/products/trash'),

  // Stock
  adjustStock: (body: AdjustmentRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.adjustStock(body))
      : request<MovementResponse>('POST', '/api/stock/adjustments', { body }),
  listMovements: (params?: { productId?: number; type?: MovementType; from?: string; to?: string; page?: number; size?: number }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.listMovements(params ?? {}))
      : request<PageResponse<MovementResponse>>('GET', `/api/stock/movements${buildQuery(params ?? {})}`),

  // Dealers
  listDealers: () =>
    isDemoMode() ? demoWrap(() => demoStore.listDealers()) : request<DealerResponse[]>('GET', '/api/dealers'),
  createDealer: (body: DealerRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.createDealer(body))
      : request<DealerResponse>('POST', '/api/dealers', { body }),
  updateDealer: (id: number, body: DealerRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.updateDealer(id, body))
      : request<DealerResponse>('PUT', `/api/dealers/${id}`, { body }),
  archiveDealer: (id: number) =>
    isDemoMode() ? demoWrap(() => demoStore.archiveDealer(id)) : request<void>('DELETE', `/api/dealers/${id}`),

  // Purchases
  listPurchases: (params?: { status?: PurchaseStatus; dealerId?: number; from?: string; to?: string; page?: number; size?: number }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.listPurchases(params ?? {}))
      : request<PageResponse<PurchaseSummary>>('GET', `/api/purchases${buildQuery(params ?? {})}`),
  listReceivablePurchases: () =>
    isDemoMode()
      ? demoWrap(() => demoStore.listReceivablePurchases())
      : request<ReceivablePurchaseResponse[]>('GET', '/api/purchases/receivable'),
  getPurchase: (id: number) =>
    isDemoMode() ? demoWrap(() => demoStore.getPurchase(id)) : request<PurchaseResponse>('GET', `/api/purchases/${id}`),
  createPurchase: (body: PurchaseRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.createPurchase(body))
      : request<PurchaseResponse>('POST', '/api/purchases', { body }),
  placePurchase: (id: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.placePurchase(id))
      : request<PurchaseResponse>('POST', `/api/purchases/${id}/place`),
  receivePurchase: (id: number, body: ReceiveRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.receivePurchase(id, body))
      : request<PurchaseResponse>('POST', `/api/purchases/${id}/receive`, { body }),
  payPurchase: (id: number, body: PaymentRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.payPurchase(id, body))
      : request<PurchaseResponse>('POST', `/api/purchases/${id}/payments`, { body }),
  cancelPurchase: (id: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.cancelPurchase(id))
      : request<PurchaseResponse>('POST', `/api/purchases/${id}/cancel`),
  closePurchase: (id: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.closePurchase(id))
      : request<PurchaseResponse>('POST', `/api/purchases/${id}/close`),

  // Sales
  listSales: (params?: { status?: SaleStatus; customer?: string; from?: string; to?: string; page?: number; size?: number }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.listSales(params ?? {}))
      : request<PageResponse<SaleSummary>>('GET', `/api/sales${buildQuery(params ?? {})}`),
  getSale: (id: number) =>
    isDemoMode() ? demoWrap(() => demoStore.getSale(id)) : request<SaleResponse>('GET', `/api/sales/${id}`),
  checkout: (body: SaleRequest, idempotencyKey: string) =>
    isDemoMode()
      ? demoWrap(() => demoStore.checkout(body, idempotencyKey))
      : request<SaleResponse>('POST', '/api/sales', {
          body,
          headers: { 'Idempotency-Key': idempotencyKey },
        }),
  paySale: (id: number, body: PaymentRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.paySale(id, body))
      : request<SaleResponse>('POST', `/api/sales/${id}/payments`, { body }),
  voidSale: (id: number, reason: string) =>
    isDemoMode()
      ? demoWrap(() => demoStore.voidSale(id, reason))
      : request<SaleResponse>('POST', `/api/sales/${id}/void`, { body: { reason } }),
  returnSaleItems: (id: number, body: ReturnRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.returnSaleItems(id, body))
      : request<SaleResponse>('POST', `/api/sales/${id}/return`, { body }),
  downloadSaleReceiptPdf: async (
    id: number,
    receiptNo?: string,
    offlineFallback?: { sale: SaleResponse; settings: SettingsResponse; products: ProductResponse[] }
  ) => {
    if (isDemoMode()) {
      const sale = demoStore.getSale(id);
      generateDemoReceiptPdf(demoStore.getSettings(), sale, demoStore.getAllActiveProducts());
      return;
    }
    if (id < 0 && offlineFallback) {
      generateDemoReceiptPdf(offlineFallback.settings, offlineFallback.sale, offlineFallback.products);
      return;
    }
    try {
      const blob = await requestBlob('GET', `/api/sales/${id}/receipt`);
      downloadBlob(`receipt-${receiptNo || id}.pdf`, blob);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0 && offlineFallback) {
        generateDemoReceiptPdf(offlineFallback.settings, offlineFallback.sale, offlineFallback.products);
        return;
      }
      throw err;
    }
  },

  // Tasks
  listTasks: (params?: { status?: TaskStatus; page?: number; size?: number }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.listTasks(params?.status, params?.page, params?.size))
      : request<PageResponse<TaskResponse>>('GET', `/api/tasks${buildQuery(params ?? {})}`),
  createTask: (body: TaskRequest) =>
    isDemoMode() ? demoWrap(() => demoStore.createTask(body)) : request<TaskResponse>('POST', '/api/tasks', { body }),
  changeTaskStatus: (id: number, status: TaskStatus) =>
    isDemoMode()
      ? demoWrap(() => demoStore.changeTaskStatus(id, status))
      : request<TaskResponse>('POST', `/api/tasks/${id}/status`, { body: { status } }),
  createOrderTaskFromProduct: (productId: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.createOrderTaskFromProduct(productId))
      : request<TaskResponse>('POST', `/api/tasks/from-product/${productId}`),

  // Notifications
  listNotifications: (params?: { unseenOnly?: boolean; page?: number; size?: number }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.listNotifications(params?.unseenOnly, params?.page, params?.size))
      : request<PageResponse<NotificationResponse>>('GET', `/api/notifications${buildQuery(params ?? {})}`),
  markNotificationSeen: (id: number) =>
    isDemoMode()
      ? demoWrap(() => demoStore.markNotificationSeen(id))
      : request<NotificationResponse>('POST', `/api/notifications/${id}/seen`),
  markAllNotificationsSeen: () =>
    isDemoMode()
      ? demoWrap(() => ({ updated: demoStore.markAllNotificationsSeen() }))
      : request<{ updated: number }>('POST', '/api/notifications/seen-all'),

  // Reports & AI Business Analysis
  getAnalysis: () =>
    isDemoMode()
      ? demoWrap(() => demoStore.getAnalysis())
      : request<BusinessAnalysisResponse>('GET', '/api/analysis'),
  salesReport: (params?: { from?: string; to?: string }) =>
    isDemoMode()
      ? demoWrap(() => demoStore.salesReport(params?.from, params?.to))
      : request<SalesReportResponse>('GET', `/api/reports/sales${buildQuery(params ?? {})}`),
  exportInventoryPdf: async () => {
    if (isDemoMode()) {
      generateDemoInventoryPdf(demoStore.getSettings(), demoStore.getAllActiveProducts());
      return;
    }
    const blob = await requestBlob('GET', '/api/reports/inventory/pdf');
    downloadBlob('inventory-report.pdf', blob);
  },
  exportMovementsPdf: async (params?: { productId?: number; type?: MovementType; from?: string; to?: string }) => {
    if (isDemoMode()) {
      const page = demoStore.listMovements({ ...(params ?? {}), page: 0, size: 500 });
      generateDemoMovementsPdf(demoStore.getSettings(), page.content, demoStore.getAllActiveProducts());
      return;
    }
    const blob = await requestBlob('GET', `/api/reports/movements/pdf${buildQuery(params ?? {})}`);
    downloadBlob('stock-ledger.pdf', blob);
  },

  // Reviews, Ratings & Complaints ("Help us build better")
  listFeedback: () =>
    isDemoMode() ? demoWrap(() => demoStore.listFeedback()) : request<FeedbackResponse[]>('GET', '/api/feedback'),
  submitFeedback: (body: FeedbackRequest) =>
    isDemoMode()
      ? demoWrap(() => demoStore.submitFeedback(body))
      : request<FeedbackResponse>('POST', '/api/feedback', { body }),

  // Private Developer Feedback Inbox (/admin/feedback) — protected by X-Admin-Key
  adminListFeedback: (adminKey: string) =>
    request<AdminFeedbackResponse>('GET', '/api/admin/feedback', {
      headers: { 'X-Admin-Key': adminKey },
    }),
  adminUpdateFeedbackStatus: (id: number, status: FeedbackStatus, adminKey: string, adminReply?: string) =>
    request<FeedbackResponse>('PATCH', `/api/admin/feedback/${id}/status`, {
      body: adminReply !== undefined ? { status, adminReply } : { status },
      headers: { 'X-Admin-Key': adminKey },
    }),
};
