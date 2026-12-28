import {
  AdjustmentRequest,
  BusinessAnalysisResponse,
  DashboardResponse,
  DealerRequest,
  DealerResponse,
  FeedbackRequest,
  FeedbackResponse,
  MovementResponse,
  MovementType,
  NotificationResponse,
  PageResponse,
  PaymentRequest,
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

import { normalizeName, validateEmail, validateName, validateNewPassword } from '../utils/validation';
import { generateSkuFromName } from '../utils/labelParser';

const nowIso = (offsetHours = 0) => new Date(Date.now() + offsetHours * 3600_000).toISOString();
const dateOffset = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
};

interface DemoState {
  nextId: number;
  settings: SettingsResponse;
  users: UserResponse[];
  currentUserId: number;
  dealers: (DealerResponse & { active: boolean })[];
  products: ProductResponse[];
  expiryAlertedIds: Set<number>;
  movements: MovementResponse[];
  purchases: PurchaseResponse[];
  sales: (SaleResponse & { idempotencyKey?: string; itemCosts: Record<number, number> })[];
  tasks: TaskResponse[];
  notifications: NotificationResponse[];
  feedback: FeedbackResponse[];
}

function computeExpiry(expiryDate: string | null): {
  expiringSoon: boolean;
  expired: boolean;
  daysUntilExpiry: number | null;
} {
  if (!expiryDate) return { expiringSoon: false, expired: false, daysUntilExpiry: null };
  const todayStr = new Date().toISOString().slice(0, 10);
  const cutoff = new Date(`${todayStr}T00:00:00Z`);
  cutoff.setUTCMonth(cutoff.getUTCMonth() + 12);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const expMs = Date.parse(`${expiryDate}T00:00:00Z`);
  const days = Number.isNaN(expMs) ? null : Math.round((expMs - todayMs) / 86400_000);
  const expired = expiryDate < todayStr;
  const expiringSoon = !expired && expiryDate <= cutoffStr;
  return { expiringSoon, expired, daysUntilExpiry: days };
}

function computeLowStock(p: ProductResponse, defaultPct: number): ProductResponse {
  const pct = p.reorderPct ?? defaultPct;
  const threshold = Math.floor((p.referenceLevel * pct) / 100);
  const lowStock = p.referenceLevel > 0 && p.quantityOnHand <= threshold;
  const exp = computeExpiry(p.expiryDate);
  return { ...p, lowStockThreshold: threshold, lowStock, ...exp };
}

function createInitialState(): DemoState {
  const settings: SettingsResponse = {
    id: 1,
    name: 'Pereowei Mart',
    currency: 'NGN',
    timezone: 'Africa/Lagos',
    defaultLowStockPct: 40,
  };

  const users: UserResponse[] = [
    { id: 1, name: 'Tariere Ebiware', email: 'tariere@pereowei.demo', role: 'OWNER', active: true },
    { id: 2, name: 'Preye Timipre', email: 'preye@pereowei.demo', role: 'MANAGER', active: true },
    { id: 3, name: 'Ebiere Owei', email: 'ebiere@pereowei.demo', role: 'STAFF', active: true },
  ];

  const dealers: (DealerResponse & { active: boolean })[] = [
    {
      id: 10,
      name: 'Tamuno-Ebi Wholesale',
      phone: '+234 803 234 8910',
      email: 'orders@tamunoebi.ng',
      address: '42 Mbiama-Yenagoa Rd, Yenagoa, Bayelsa',
      paymentTerms: 'Net 14',
      notes: 'Primary grains, organic oils, and pantry distributor.',
      outstandingBalance: 420000,
      active: true,
    },
    {
      id: 11,
      name: 'Izon Roasters Supply',
      phone: '+234 809 782 1140',
      email: 'supply@izonroast.ng',
      address: '18 GRA Phase 2, Port Harcourt, Rivers',
      paymentTerms: 'Net 30',
      notes: 'Delivers Tuesdays & Fridays.',
      outstandingBalance: 185000,
      active: true,
    },
    {
      id: 12,
      name: 'Brass Creek Dairy Co.',
      phone: '+234 805 609 4421',
      email: 'dispatch@brasscreek.ng',
      address: '12 Airport Rd, Warri, Delta',
      paymentTerms: 'Due on receipt',
      notes: 'Cold-chain delivery required.',
      outstandingBalance: 0,
      active: true,
    },
  ];

  const rawProducts: ProductResponse[] = [
    {
      id: 101,
      sku: 'GRN-RICE-5K',
      name: 'Organic Basmati Rice 5kg',
      unit: 'bag',
      category: 'Grains',
      costPrice: 16500,
      sellingPrice: 24000,
      quantityOnHand: 42,
      referenceLevel: 60,
      reorderPct: null,
      lowStockThreshold: 24,
      lowStock: false,
      preferredDealerId: 10,
      expiryDate: dateOffset(420),
      expiringSoon: false,
      expired: false,
      daysUntilExpiry: 420,
      active: true,
    },
    {
      id: 102,
      sku: 'OIL-OLIV-1L',
      name: 'Cold-Pressed Olive Oil 1L',
      unit: 'bottle',
      category: 'Oils & Condiments',
      costPrice: 11500,
      sellingPrice: 18500,
      quantityOnHand: 12,
      referenceLevel: 40,
      reorderPct: null,
      lowStockThreshold: 16,
      lowStock: true,
      preferredDealerId: 10,
      expiryDate: dateOffset(140),
      expiringSoon: true,
      expired: false,
      daysUntilExpiry: 140,
      active: true,
    },
    {
      id: 103,
      sku: 'COF-ETH-1K',
      name: 'Single-Origin Espresso Beans 1kg',
      unit: 'pack',
      category: 'Beverages',
      costPrice: 19000,
      sellingPrice: 29500,
      quantityOnHand: 0,
      referenceLevel: 25,
      reorderPct: null,
      lowStockThreshold: 10,
      lowStock: true,
      preferredDealerId: 11,
      expiryDate: dateOffset(260),
      expiringSoon: false,
      expired: false,
      daysUntilExpiry: 260,
      active: true,
    },
    {
      id: 104,
      sku: 'TEA-MAT-250',
      name: 'Ceremonial Matcha Tin 250g',
      unit: 'tin',
      category: 'Beverages',
      costPrice: 22000,
      sellingPrice: 34000,
      quantityOnHand: 18,
      referenceLevel: 30,
      reorderPct: null,
      lowStockThreshold: 12,
      lowStock: false,
      preferredDealerId: 11,
      expiryDate: null,
      expiringSoon: false,
      expired: false,
      daysUntilExpiry: null,
      active: true,
    },
    {
      id: 105,
      sku: 'DRY-OAT-1L',
      name: 'Barista Oat Milk 1L',
      unit: 'carton',
      category: 'Dairy & Alt',
      costPrice: 2800,
      sellingPrice: 4500,
      quantityOnHand: 15,
      referenceLevel: 50,
      reorderPct: null,
      lowStockThreshold: 20,
      lowStock: true,
      preferredDealerId: 12,
      expiryDate: dateOffset(92),
      expiringSoon: true,
      expired: false,
      daysUntilExpiry: 92,
      active: true,
    },
    {
      id: 106,
      sku: 'HNY-RAW-500',
      name: 'Wildflower Raw Honey 500g',
      unit: 'jar',
      category: 'Pantry',
      costPrice: 7500,
      sellingPrice: 12500,
      quantityOnHand: 28,
      referenceLevel: 35,
      reorderPct: null,
      lowStockThreshold: 14,
      lowStock: false,
      preferredDealerId: 10,
      expiryDate: null,
      expiringSoon: false,
      expired: false,
      daysUntilExpiry: null,
      active: true,
    },
  ].map((p) => computeLowStock(p, settings.defaultLowStockPct));

  const purchases: PurchaseResponse[] = [
    {
      id: 201,
      dealerId: 10,
      dealerName: 'Tamuno-Ebi Wholesale',
      refNo: 'PO-2026-041',
      status: 'PARTIALLY_RECEIVED',
      orderDate: dateOffset(-3),
      receivedDate: null,
      total: 840000,
      amountPaid: 420000,
      balance: 420000,
      items: [
        { id: 301, productId: 101, productName: 'Organic Basmati Rice 5kg', qtyOrdered: 30, qtyReceived: 20, unitCost: 16500 },
        { id: 302, productId: 102, productName: 'Cold-Pressed Olive Oil 1L', qtyOrdered: 30, qtyReceived: 10, unitCost: 11500 },
      ],
      payments: [{ id: 401, amount: 420000, method: 'TRANSFER', paidAt: nowIso(-48) }],
    },
    {
      id: 202,
      dealerId: 11,
      dealerName: 'Izon Roasters Supply',
      refNo: 'PO-2026-042',
      status: 'ORDERED',
      orderDate: dateOffset(-1),
      receivedDate: null,
      total: 380000,
      amountPaid: 195000,
      balance: 185000,
      items: [
        { id: 303, productId: 103, productName: 'Single-Origin Espresso Beans 1kg', qtyOrdered: 20, qtyReceived: 0, unitCost: 19000 },
      ],
      payments: [{ id: 402, amount: 195000, method: 'TRANSFER', paidAt: nowIso(-18) }],
    },
  ];

  const sales: DemoState['sales'] = [
    {
      id: 501,
      receiptNo: 'R000501',
      customerName: 'Doupere Creek Bistro',
      status: 'COMPLETED',
      discount: 5000,
      total: 177000,
      amountPaid: 130000,
      refundedAmount: 0,
      balance: 47000,
      voidReason: null,
      soldAt: nowIso(-2),
      items: [
        { id: 601, productId: 101, productName: 'Organic Basmati Rice 5kg', quantity: 4, qtyReturned: 0, unitPrice: 24000, lineTotal: 96000 },
        { id: 602, productId: 104, productName: 'Ceremonial Matcha Tin 250g', quantity: 2, qtyReturned: 0, unitPrice: 34000, lineTotal: 68000 },
        { id: 603, productId: 105, productName: 'Barista Oat Milk 1L', quantity: 4, qtyReturned: 0, unitPrice: 4500, lineTotal: 18000 },
      ],
      payments: [{ id: 701, amount: 130000, method: 'TRANSFER', paidAt: nowIso(-2) }],
      itemCosts: { 601: 16500, 602: 22000, 603: 2800 },
    },
    {
      id: 502,
      receiptNo: 'R000502',
      customerName: 'Boma Diepreye',
      status: 'COMPLETED',
      discount: 0,
      total: 62000,
      amountPaid: 62000,
      refundedAmount: 0,
      balance: 0,
      voidReason: null,
      soldAt: nowIso(-5),
      items: [
        { id: 604, productId: 102, productName: 'Cold-Pressed Olive Oil 1L', quantity: 2, qtyReturned: 0, unitPrice: 18500, lineTotal: 37000 },
        { id: 605, productId: 106, productName: 'Wildflower Raw Honey 500g', quantity: 2, qtyReturned: 0, unitPrice: 12500, lineTotal: 25000 },
      ],
      payments: [{ id: 702, amount: 62000, method: 'CARD', paidAt: nowIso(-5) }],
      itemCosts: { 604: 11500, 605: 7500 },
    },
  ];

  const movements: MovementResponse[] = [
    { id: 801, productId: 101, type: 'SALE', quantityChange: -4, quantityAfter: 42, referenceType: 'SALE', referenceId: 501, reason: null, createdBy: 1, createdAt: nowIso(-2) },
    { id: 802, productId: 105, type: 'SALE', quantityChange: -4, quantityAfter: 9, referenceType: 'SALE', referenceId: 501, reason: null, createdBy: 1, createdAt: nowIso(-2) },
    { id: 803, productId: 102, type: 'SALE', quantityChange: -2, quantityAfter: 6, referenceType: 'SALE', referenceId: 502, reason: null, createdBy: 3, createdAt: nowIso(-5) },
    { id: 804, productId: 103, type: 'ADJUSTMENT', quantityChange: -2, quantityAfter: 0, referenceType: 'ADJUSTMENT', referenceId: null, reason: 'Damaged bags in storage', createdBy: 2, createdAt: nowIso(-9) },
    { id: 805, productId: 101, type: 'PURCHASE', quantityChange: 20, quantityAfter: 46, referenceType: 'PURCHASE', referenceId: 201, reason: 'Received from Tamuno-Ebi Wholesale', createdBy: 3, createdAt: nowIso(-28) },
  ];

  const tasks: TaskResponse[] = [
    {
      id: 901,
      type: 'ORDER',
      title: 'Order Single-Origin Espresso Beans 1kg from Izon Roasters Supply',
      description: 'Urgent restock — completely out of stock.',
      status: 'ORDERED',
      priority: 'HIGH',
      dueDate: dateOffset(-1),
      dealerId: 11,
      productId: 103,
      quantity: 25,
      assigneeId: 2,
      overdue: true,
    },
    {
      id: 902,
      type: 'ORDER',
      title: 'Restock Cold-Pressed Olive Oil 1L',
      description: 'Only 6 bottles left against threshold of 10.',
      status: 'TO_DO',
      priority: 'MEDIUM',
      dueDate: dateOffset(2),
      dealerId: 10,
      productId: 102,
      quantity: 34,
      assigneeId: 2,
      overdue: false,
    },
    {
      id: 903,
      type: 'STOCK_COUNT',
      title: 'Weekly cold-storage dairy audit',
      description: 'Verify oat milk and chilled items before Friday delivery.',
      status: 'TO_DO',
      priority: 'LOW',
      dueDate: dateOffset(3),
      dealerId: 12,
      productId: 105,
      quantity: null,
      assigneeId: 3,
      overdue: false,
    },
  ];

  const notifications: NotificationResponse[] = [
    {
      id: 1001,
      productId: 103,
      type: 'OUT_OF_STOCK',
      message: 'Out of stock: Single-Origin Espresso Beans 1kg (COF-ETH-1K) has none left.',
      seen: false,
      createdAt: nowIso(-9),
    },
    {
      id: 1002,
      productId: 102,
      type: 'LOW_STOCK',
      message: 'Low stock: Cold-Pressed Olive Oil 1L (OIL-OLIV-1L) has 6 bottle left (alert level 10).',
      seen: false,
      createdAt: nowIso(-5),
    },
    {
      id: 1003,
      productId: 105,
      type: 'LOW_STOCK',
      message: 'Low stock: Barista Oat Milk 1L (DRY-OAT-1L) has 9 carton left (alert level 10).',
      seen: false,
      createdAt: nowIso(-2),
    },
    {
      id: 1004,
      productId: 105,
      type: 'EXPIRING_SOON',
      message: `Expiring soon: Barista Oat Milk 1L (DRY-OAT-1L) expires on ${dateOffset(92)} (92 days remaining, within 1-year alert window).`,
      seen: false,
      createdAt: nowIso(-1),
    },
  ];

  const feedback: FeedbackResponse[] = [
    {
      id: 1101,
      type: 'REVIEW',
      category: 'Sales Counter & Receipts',
      rating: 5,
      subject: 'Fast receipt PDFs for customers',
      message: 'Generating branded NGN receipts right after checkout saves us time every afternoon.',
      authorName: 'Tariere Ebiware',
      status: 'RESOLVED',
      adminReply: 'Thank you Tariere! Glad the NGN receipts are saving your team time every day.',
      repliedAt: nowIso(-12),
      createdAt: nowIso(-18),
    },
  ];

  return {
    nextId: 2000,
    settings,
    users,
    currentUserId: 1,
    dealers,
    products: rawProducts,
    expiryAlertedIds: new Set<number>([102, 105]),
    movements,
    purchases,
    sales,
    tasks,
    notifications,
    feedback,
  };
}

let state: DemoState = createInitialState();

function paginate<T>(items: T[], page = 0, size = 20): PageResponse<T> {
  const start = page * size;
  const content = items.slice(start, start + size);
  return {
    content,
    page: {
      size,
      number: page,
      totalElements: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / size)),
    },
  };
}

function recordMovement(
  product: ProductResponse,
  type: MovementType,
  change: number,
  referenceType: string | null,
  referenceId: number | null,
  reason: string | null
): MovementResponse {
  const prev = product.quantityOnHand;
  const next = prev + change;
  if (next < 0) {
    throw new Error(`Not enough stock for ${product.name} (${product.sku}): ${prev} available, ${-change} requested`);
  }
  const updated = computeLowStock({ ...product, quantityOnHand: next }, state.settings.defaultLowStockPct);
  state.products = state.products.map((p) => (p.id === product.id ? updated : p));

  const mv: MovementResponse = {
    id: ++state.nextId,
    productId: product.id,
    type,
    quantityChange: change,
    quantityAfter: next,
    referenceType,
    referenceId,
    reason,
    createdBy: state.currentUserId,
    createdAt: new Date().toISOString(),
  };
  state.movements = [mv, ...state.movements];

  if (updated.lowStock && (!product.lowStock || (prev > 0 && next === 0))) {
    const out = next === 0;
    state.notifications = [
      {
        id: ++state.nextId,
        productId: updated.id,
        type: out ? 'OUT_OF_STOCK' : 'LOW_STOCK',
        message: out
          ? `Out of stock: ${updated.name} (${updated.sku}) has none left.`
          : `Low stock: ${updated.name} (${updated.sku}) has ${next} ${updated.unit} left (alert level ${updated.lowStockThreshold}).`,
        seen: false,
        createdAt: new Date().toISOString(),
      },
      ...state.notifications,
    ];
  }
  return mv;
}

function recomputeDealerBalances() {
  const owing = new Set<PurchaseStatus>(['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED']);
  state.dealers = state.dealers.map((d) => {
    const bal = state.purchases
      .filter((p) => p.dealerId === d.id && owing.has(p.status))
      .reduce((acc, p) => acc + p.balance, 0);
    return { ...d, outstandingBalance: Number(bal.toFixed(2)) };
  });
}

function evaluateDemoExpiry(p: ProductResponse) {
  if (!p.active || !p.expiryDate) {
    state.expiryAlertedIds.delete(p.id);
    return;
  }
  const needsAlert = p.expired || p.expiringSoon;
  if (needsAlert) {
    if (!state.expiryAlertedIds.has(p.id)) {
      state.expiryAlertedIds.add(p.id);
      const type = p.expired ? 'EXPIRED' : 'EXPIRING_SOON';
      const msg = p.expired
        ? `Expired: ${p.name} (${p.sku}) expired on ${p.expiryDate}. Remove from active shelf.`
        : `Expiring soon: ${p.name} (${p.sku}) expires on ${p.expiryDate} (${p.daysUntilExpiry} days remaining, within 1-year alert window).`;
      state.notifications = [
        {
          id: ++state.nextId,
          productId: p.id,
          type,
          message: msg,
          seen: false,
          createdAt: new Date().toISOString(),
        },
        ...state.notifications,
      ];
    }
  } else {
    state.expiryAlertedIds.delete(p.id);
  }
}

export const demoStore = {
  reset() {
    state = createInitialState();
  },
  getCurrentUser(): UserResponse {
    return state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
  },
  switchRole(role: Role): UserResponse {
    const found = state.users.find((u) => u.role === role);
    if (found) state.currentUserId = found.id;
    return this.getCurrentUser();
  },
  getSettings(): SettingsResponse {
    return { ...state.settings };
  },
  updateSettings(req: Omit<SettingsResponse, 'id'>): SettingsResponse {
    const err = validateName(req.name, 'Business name');
    if (err) throw new Error(err);
    if (req.currency.trim().toUpperCase() !== 'NGN') {
      throw new Error('Only NGN currency is supported');
    }
    state.settings = { ...state.settings, ...req, name: normalizeName(req.name), currency: 'NGN' };
    state.products = state.products.map((p) => computeLowStock(p, state.settings.defaultLowStockPct));
    return { ...state.settings };
  },
  getDashboard(): DashboardResponse {
    recomputeDealerBalances();
    const activeProducts = state.products.filter((p) => p.active);
    const completedSales = state.sales.filter((s) => s.status === 'COMPLETED');
    const todayStr = new Date().toISOString().slice(0, 10);
    const salesToday = completedSales
      .filter((s) => s.soldAt.slice(0, 10) === todayStr)
      .reduce((a, s) => a + s.total, 0);
    const salesThisMonth = completedSales.reduce((a, s) => a + s.total, 0);
    const stockValue = activeProducts.reduce((a, p) => a + p.costPrice * p.quantityOnHand, 0);
    const lowStockProducts = activeProducts.filter((p) => p.lowStock).length;
    const outOfStockProducts = activeProducts.filter((p) => p.quantityOnHand === 0).length;
    const expiringProducts = activeProducts.filter((p) => p.expired || p.expiringSoon).length;
    const owedToDealers = state.dealers.reduce((a, d) => a + d.outstandingBalance, 0);
    const owedByCustomers = completedSales.reduce((a, s) => a + s.balance, 0);
    const openTasks = state.tasks.filter((t) => t.status === 'TO_DO' || t.status === 'ORDERED');
    return {
      salesToday: Number(salesToday.toFixed(2)),
      salesThisMonth: Number(salesThisMonth.toFixed(2)),
      stockValue: Number(stockValue.toFixed(2)),
      lowStockProducts,
      outOfStockProducts,
      expiringProducts,
      owedToDealers: Number(owedToDealers.toFixed(2)),
      owedByCustomers: Number(owedByCustomers.toFixed(2)),
      openTasks: openTasks.length,
      overdueTasks: openTasks.filter((t) => t.overdue).length,
      unseenNotifications: state.notifications.filter((n) => !n.seen).length,
    };
  },
  listProducts(q?: string, page = 0, size = 20): PageResponse<ProductResponse> {
    const query = q?.trim().toLowerCase();
    const list = state.products
      .filter((p) => p.active)
      .filter((p) => !query || p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query))
      .sort((a, b) => a.name.localeCompare(b.name));
    return paginate(list, page, size);
  },
  listLowStock(): ProductResponse[] {
    return state.products.filter((p) => p.active && p.lowStock);
  },
  listExpiringProducts(): ProductResponse[] {
    return state.products
      .filter((p) => p.active && (p.expired || p.expiringSoon))
      .sort((a, b) => (a.expiryDate ?? '').localeCompare(b.expiryDate ?? ''));
  },
  getAllActiveProducts(): ProductResponse[] {
    return state.products.filter((p) => p.active);
  },
  createProduct(req: ProductRequest): ProductResponse {
    const sku = (req.sku && req.sku.trim()) || generateSkuFromName(req.name);
    if (state.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      throw new Error(`A product with SKU ${sku} already exists`);
    }
    const opening = req.openingQuantity ?? 0;
    const created = computeLowStock(
      {
        id: ++state.nextId,
        sku,
        name: req.name.trim(),
        unit: req.unit?.trim() || 'piece',
        category: req.category?.trim() || null,
        costPrice: req.costPrice,
        sellingPrice: req.sellingPrice,
        quantityOnHand: 0,
        referenceLevel: req.referenceLevel ?? opening,
        reorderPct: req.reorderPct ?? null,
        lowStockThreshold: 0,
        lowStock: false,
        preferredDealerId: req.preferredDealerId ?? null,
        expiryDate: req.expiryDate || null,
        expiringSoon: false,
        expired: false,
        daysUntilExpiry: null,
        deletedAt: null,
        daysLeftInTrash: null,
        active: true,
      },
      state.settings.defaultLowStockPct
    );
    state.products = [...state.products, created];
    if (opening > 0) {
      recordMovement(created, 'OPENING', opening, 'PRODUCT', created.id, 'Opening stock');
    }
    const saved = state.products.find((p) => p.id === created.id)!;
    evaluateDemoExpiry(saved);
    return saved;
  },
  updateProduct(id: number, req: ProductRequest): ProductResponse {
    const existing = state.products.find((p) => p.id === id);
    if (!existing) throw new Error('Product not found');
    const sku = (req.sku && req.sku.trim()) || existing.sku;
    const updated = computeLowStock(
      {
        ...existing,
        sku,
        name: req.name.trim(),
        unit: req.unit?.trim() || 'piece',
        category: req.category?.trim() || null,
        costPrice: req.costPrice,
        sellingPrice: req.sellingPrice,
        referenceLevel: req.referenceLevel ?? existing.referenceLevel,
        reorderPct: req.reorderPct ?? null,
        preferredDealerId: req.preferredDealerId ?? null,
        expiryDate: req.expiryDate !== undefined ? req.expiryDate || null : existing.expiryDate,
      },
      state.settings.defaultLowStockPct
    );
    state.products = state.products.map((p) => (p.id === id ? updated : p));
    evaluateDemoExpiry(updated);
    return updated;
  },
  listTrash(): ProductResponse[] {
    const now = Date.now();
    return state.products
      .filter((p) => !p.active && p.deletedAt)
      .map((p) => {
        const elapsedDays = Math.floor((now - Date.parse(p.deletedAt!)) / 86400_000);
        return { ...p, daysLeftInTrash: Math.max(0, 30 - elapsedDays) };
      })
      .filter((p) => (p.daysLeftInTrash ?? 0) > 0)
      .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
  },
  archiveProduct(id: number) {
    const nowIsoStr = new Date().toISOString();
    state.products = state.products.map((p) =>
      p.id === id ? { ...p, active: false, deletedAt: nowIsoStr, daysLeftInTrash: 30 } : p
    );
  },
  restoreProduct(id: number): ProductResponse {
    const existing = state.products.find((p) => p.id === id);
    if (!existing) throw new Error('Product not found');
    const restored = computeLowStock(
      { ...existing, active: true, deletedAt: null, daysLeftInTrash: null },
      state.settings.defaultLowStockPct
    );
    state.products = state.products.map((p) => (p.id === id ? restored : p));
    evaluateDemoExpiry(restored);
    return restored;
  },
  deleteFromTrash(id: number) {
    state.products = state.products.filter((p) => p.id !== id);
  },
  clearTrash(): number {
    const trashed = state.products.filter((p) => !p.active && p.deletedAt);
    const ids = new Set(trashed.map((p) => p.id));
    state.products = state.products.filter((p) => !ids.has(p.id));
    return trashed.length;
  },
  adjustStock(req: AdjustmentRequest): MovementResponse {
    if (req.delta === 0) throw new Error('The adjustment must not be zero');
    const prod = state.products.find((p) => p.id === req.productId);
    if (!prod) throw new Error('Product not found');
    return recordMovement(prod, 'ADJUSTMENT', req.delta, 'ADJUSTMENT', null, req.reason.trim());
  },
  listMovements(params: { productId?: number; type?: MovementType; page?: number; size?: number }): PageResponse<MovementResponse> {
    const list = state.movements.filter(
      (m) =>
        (!params.productId || m.productId === params.productId) &&
        (!params.type || m.type === params.type)
    );
    return paginate(list, params.page ?? 0, params.size ?? 20);
  },
  listDealers(): DealerResponse[] {
    recomputeDealerBalances();
    return state.dealers.filter((d) => d.active).map(({ active: _, ...rest }) => rest);
  },
  createDealer(req: DealerRequest): DealerResponse {
    const created = {
      id: ++state.nextId,
      name: req.name.trim(),
      phone: req.phone?.trim() || null,
      email: req.email?.trim() || null,
      address: req.address?.trim() || null,
      paymentTerms: req.paymentTerms?.trim() || null,
      notes: req.notes?.trim() || null,
      outstandingBalance: 0,
      active: true,
    };
    state.dealers = [...state.dealers, created];
    return created;
  },
  updateDealer(id: number, req: DealerRequest): DealerResponse {
    const existing = state.dealers.find((d) => d.id === id);
    if (!existing) throw new Error('Dealer not found');
    const updated = {
      ...existing,
      name: req.name.trim(),
      phone: req.phone?.trim() || null,
      email: req.email?.trim() || null,
      address: req.address?.trim() || null,
      paymentTerms: req.paymentTerms?.trim() || null,
      notes: req.notes?.trim() || null,
    };
    state.dealers = state.dealers.map((d) => (d.id === id ? updated : d));
    return updated;
  },
  archiveDealer(id: number) {
    state.dealers = state.dealers.map((d) => (d.id === id ? { ...d, active: false } : d));
  },
  listPurchases(params: { status?: PurchaseStatus; dealerId?: number; page?: number; size?: number }): PageResponse<PurchaseSummary> {
    const list = state.purchases
      .filter((p) => (!params.status || p.status === params.status) && (!params.dealerId || p.dealerId === params.dealerId))
      .sort((a, b) => b.id - a.id);
    return paginate(list, params.page ?? 0, params.size ?? 20);
  },
  listReceivablePurchases(): ReceivablePurchaseResponse[] {
    return state.purchases
      .filter((p) => p.status === 'ORDERED' || p.status === 'PARTIALLY_RECEIVED')
      .map((p) => ({
        id: p.id,
        dealerId: p.dealerId,
        dealerName: p.dealerName,
        refNo: p.refNo,
        status: p.status,
        orderDate: p.orderDate,
        items: p.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          productName: i.productName,
          qtyOrdered: i.qtyOrdered,
          qtyReceived: i.qtyReceived,
          qtyRemaining: Math.max(0, i.qtyOrdered - i.qtyReceived),
        })),
      }));
  },
  getPurchase(id: number): PurchaseResponse {
    const found = state.purchases.find((p) => p.id === id);
    if (!found) throw new Error('Purchase not found');
    return found;
  },
  createPurchase(req: PurchaseRequest): PurchaseResponse {
    const dealer = state.dealers.find((d) => d.id === req.dealerId && d.active);
    if (!dealer) throw new Error('Dealer not found or archived');
    const items = req.items.map((line) => {
      const prod = state.products.find((p) => p.id === line.productId && p.active);
      if (!prod) throw new Error('Product not found or archived');
      return {
        id: ++state.nextId,
        productId: prod.id,
        productName: prod.name,
        qtyOrdered: line.quantity,
        qtyReceived: 0,
        unitCost: line.unitCost ?? prod.costPrice,
      };
    });
    const total = Number(items.reduce((a, i) => a + i.qtyOrdered * i.unitCost, 0).toFixed(2));
    const po: PurchaseResponse = {
      id: ++state.nextId,
      dealerId: dealer.id,
      dealerName: dealer.name,
      refNo: req.refNo?.trim() || `PO-${new Date().getFullYear()}-${state.nextId}`,
      status: 'DRAFT',
      orderDate: req.orderDate || dateOffset(0),
      receivedDate: null,
      total,
      amountPaid: 0,
      balance: total,
      items,
      payments: [],
    };
    state.purchases = [po, ...state.purchases];
    return po;
  },
  placePurchase(id: number): PurchaseResponse {
    const po = this.getPurchase(id);
    if (po.status !== 'DRAFT') throw new Error('Only DRAFT purchases can be placed');
    po.status = 'ORDERED';
    recomputeDealerBalances();
    return { ...po };
  },
  receivePurchase(id: number, req: ReceiveRequest): PurchaseResponse {
    const po = this.getPurchase(id);
    if (po.status !== 'ORDERED' && po.status !== 'PARTIALLY_RECEIVED') {
      throw new Error('Only ORDERED or PARTIALLY_RECEIVED purchases can be received');
    }
    for (const line of req.lines) {
      const item = po.items.find((i) => i.id === line.itemId);
      if (!item) throw new Error('Purchase line not found');
      const rem = item.qtyOrdered - item.qtyReceived;
      if (line.quantity > rem) throw new Error(`Cannot receive ${line.quantity} of ${item.productName}: only ${rem} expected`);
      item.qtyReceived += line.quantity;
      const prod = state.products.find((p) => p.id === item.productId)!;
      recordMovement(prod, 'PURCHASE', line.quantity, 'PURCHASE', po.id, `Received from ${po.dealerName}`);
      const updatedProd = state.products.find((p) => p.id === item.productId)!;
      const newRef = Math.max(updatedProd.referenceLevel, updatedProd.quantityOnHand);
      state.products = state.products.map((p) =>
        p.id === updatedProd.id
          ? computeLowStock({ ...p, costPrice: item.unitCost, referenceLevel: newRef }, state.settings.defaultLowStockPct)
          : p
      );
    }
    const done = po.items.every((i) => i.qtyReceived >= i.qtyOrdered);
    po.status = done ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    if (done) po.receivedDate = dateOffset(0);
    return { ...po };
  },
  payPurchase(id: number, req: PaymentRequest): PurchaseResponse {
    const po = this.getPurchase(id);
    if (po.status === 'DRAFT' || po.status === 'CANCELLED') throw new Error('Payments require a placed order');
    if (req.amount > po.balance) throw new Error(`Payment exceeds balance of ${po.balance}`);
    po.payments.push({ id: ++state.nextId, amount: req.amount, method: req.method, paidAt: new Date().toISOString() });
    po.amountPaid = Number((po.amountPaid + req.amount).toFixed(2));
    po.balance = Number((po.total - po.amountPaid).toFixed(2));
    recomputeDealerBalances();
    return { ...po };
  },
  cancelPurchase(id: number): PurchaseResponse {
    const po = this.getPurchase(id);
    if (po.status !== 'DRAFT' && po.status !== 'ORDERED') throw new Error('Only DRAFT or ORDERED purchases can be cancelled');
    if (po.amountPaid > 0) throw new Error('Cannot cancel a purchase that already has payments recorded');
    po.status = 'CANCELLED';
    recomputeDealerBalances();
    return { ...po };
  },
  closePurchase(id: number): PurchaseResponse {
    const po = this.getPurchase(id);
    if (po.status !== 'PARTIALLY_RECEIVED') throw new Error('Only PARTIALLY_RECEIVED purchases can be short-closed');
    const receivedTotal = Number(po.items.reduce((a, i) => a + i.qtyReceived * i.unitCost, 0).toFixed(2));
    if (po.amountPaid > receivedTotal) {
      throw new Error(`Cannot short-close: already paid (${po.amountPaid}) exceeds received total (${receivedTotal})`);
    }
    po.items = po.items.map((i) => ({ ...i, qtyOrdered: i.qtyReceived }));
    po.total = receivedTotal;
    po.balance = Number((po.total - po.amountPaid).toFixed(2));
    po.status = 'RECEIVED';
    po.receivedDate = dateOffset(0);
    recomputeDealerBalances();
    return { ...po };
  },
  listSales(params: { status?: SaleStatus; customer?: string; page?: number; size?: number }): PageResponse<SaleSummary> {
    const c = params.customer?.trim().toLowerCase();
    const list = state.sales
      .filter(
        (s) =>
          (!params.status || s.status === params.status) &&
          (!c || (s.customerName ?? '').toLowerCase().includes(c))
      )
      .sort((a, b) => b.id - a.id);
    return paginate(list, params.page ?? 0, params.size ?? 20);
  },
  getSale(id: number): SaleResponse {
    const found = state.sales.find((s) => s.id === id);
    if (!found) throw new Error('Sale not found');
    return found;
  },
  checkout(req: SaleRequest, idempotencyKey?: string): SaleResponse {
    if (idempotencyKey) {
      const existing = state.sales.find((s) => s.idempotencyKey === idempotencyKey);
      if (existing) return existing;
    }
    const role = this.getCurrentUser().role;
    let subtotal = 0;
    let priceOverride = false;
    const itemCosts: Record<number, number> = {};
    const items = req.items.map((line) => {
      const prod = state.products.find((p) => p.id === line.productId && p.active);
      if (!prod) throw new Error('Product not found or archived');
      if (prod.quantityOnHand < line.quantity) {
        throw new Error(`Not enough stock for ${prod.name}: ${prod.quantityOnHand} available, ${line.quantity} requested`);
      }
      const unitPrice = line.unitPrice ?? prod.sellingPrice;
      if (line.unitPrice != null && line.unitPrice !== prod.sellingPrice) priceOverride = true;
      const lineTotal = Number((unitPrice * line.quantity).toFixed(2));
      subtotal += lineTotal;
      const itemId = ++state.nextId;
      itemCosts[itemId] = prod.costPrice;
      return {
        id: itemId,
        productId: prod.id,
        productName: prod.name,
        quantity: line.quantity,
        qtyReturned: 0,
        unitPrice,
        lineTotal,
      };
    });
    const discount = req.discount ?? 0;
    if ((priceOverride || discount > 0) && role === 'STAFF') {
      throw new Error('Only managers or owners can override prices or apply discounts');
    }
    if (discount > subtotal) throw new Error('Discount cannot exceed subtotal');
    const total = Number((subtotal - discount).toFixed(2));
    const paid = req.amountPaid ?? total;
    if (paid > total) throw new Error('Amount paid exceeds sale total');
    const customer = req.customerName?.trim() || null;
    if (paid < total && !customer) throw new Error('A customer name is required for credit sales');
    if (paid > 0 && !req.paymentMethod) throw new Error('A payment method is required');

    const saleId = ++state.nextId;
    const sale: DemoState['sales'][number] = {
      id: saleId,
      receiptNo: `R${String(saleId).padStart(6, '0')}`,
      customerName: customer,
      status: 'COMPLETED',
      discount,
      total,
      amountPaid: paid,
      refundedAmount: 0,
      balance: Number((total - paid).toFixed(2)),
      voidReason: null,
      soldAt: new Date().toISOString(),
      items,
      payments:
        paid > 0 && req.paymentMethod
          ? [{ id: ++state.nextId, amount: paid, method: req.paymentMethod, paidAt: new Date().toISOString() }]
          : [],
      idempotencyKey,
      itemCosts,
    };
    state.sales = [sale, ...state.sales];
    for (const item of items) {
      const prod = state.products.find((p) => p.id === item.productId)!;
      recordMovement(prod, 'SALE', -item.quantity, 'SALE', saleId, null);
    }
    return sale;
  },
  paySale(id: number, req: PaymentRequest): SaleResponse {
    const s = state.sales.find((x) => x.id === id);
    if (!s) throw new Error('Sale not found');
    if (s.status !== 'COMPLETED') throw new Error('Only completed sales can accept payments');
    if (req.amount > s.balance) throw new Error(`Payment exceeds balance of ${s.balance}`);
    s.payments.push({ id: ++state.nextId, amount: req.amount, method: req.method, paidAt: new Date().toISOString() });
    s.amountPaid = Number((s.amountPaid + req.amount).toFixed(2));
    s.balance = Number((s.total - s.amountPaid).toFixed(2));
    return { ...s };
  },
  voidSale(id: number, reason: string): SaleResponse {
    const s = state.sales.find((x) => x.id === id);
    if (!s) throw new Error('Sale not found');
    if (s.status !== 'COMPLETED') throw new Error(`Sale is already ${s.status}`);
    for (const item of s.items) {
      const rem = item.quantity - item.qtyReturned;
      if (rem > 0) {
        const prod = state.products.find((p) => p.id === item.productId)!;
        recordMovement(prod, 'RETURN', rem, 'SALE_VOID', s.id, reason.trim());
      }
    }
    if (s.amountPaid > 0) {
      s.refundedAmount = Number((s.refundedAmount + s.amountPaid).toFixed(2));
      s.amountPaid = 0;
    }
    s.balance = s.total;
    s.status = 'VOIDED';
    s.voidReason = reason.trim();
    return { ...s };
  },
  returnSaleItems(id: number, req: ReturnRequest): SaleResponse {
    const s = state.sales.find((x) => x.id === id);
    if (!s) throw new Error('Sale not found');
    if (s.status !== 'COMPLETED') throw new Error('Returns require a completed sale');
    let returnedVal = 0;
    for (const line of req.lines) {
      const item = s.items.find((i) => i.id === line.itemId);
      if (!item) throw new Error('Sale item not found');
      const rem = item.quantity - item.qtyReturned;
      if (line.quantity > rem) throw new Error(`Only ${rem} units of ${item.productName} can be returned`);
      item.qtyReturned += line.quantity;
      returnedVal += item.unitPrice * line.quantity;
      const prod = state.products.find((p) => p.id === item.productId)!;
      recordMovement(prod, 'RETURN', line.quantity, 'SALE_RETURN', s.id, req.reason.trim());
    }
    const newTotal = Math.max(0, Number((s.total - returnedVal).toFixed(2)));
    s.total = newTotal;
    if (s.amountPaid > newTotal) {
      s.refundedAmount = Number((s.refundedAmount + (s.amountPaid - newTotal)).toFixed(2));
      s.amountPaid = newTotal;
    }
    s.balance = Number((s.total - s.amountPaid).toFixed(2));
    if (s.items.every((i) => i.qtyReturned >= i.quantity)) {
      s.status = 'RETURNED';
    }
    return { ...s };
  },
  listTasks(status?: TaskStatus, page = 0, size = 20): PageResponse<TaskResponse> {
    const list = state.tasks.filter((t) => !status || t.status === status);
    return paginate(list, page, size);
  },
  createTask(req: TaskRequest): TaskResponse {
    if (req.type === 'ORDER' && (!req.productId || !req.quantity)) {
      throw new Error('An ORDER task needs a product and quantity');
    }
    const due = req.dueDate || null;
    const task: TaskResponse = {
      id: ++state.nextId,
      type: req.type,
      title: req.title.trim(),
      description: req.description?.trim() || null,
      status: 'TO_DO',
      priority: req.priority ?? 'MEDIUM',
      dueDate: due,
      dealerId: req.dealerId ?? null,
      productId: req.productId ?? null,
      quantity: req.quantity ?? null,
      assigneeId: req.assigneeId ?? null,
      overdue: Boolean(due && due < dateOffset(0)),
    };
    state.tasks = [task, ...state.tasks];
    return task;
  },
  changeTaskStatus(id: number, status: TaskStatus): TaskResponse {
    const t = state.tasks.find((x) => x.id === id);
    if (!t) throw new Error('Task not found');
    if (t.status === 'DONE' || t.status === 'CANCELLED') throw new Error(`A ${t.status} task cannot be changed`);
    t.status = status;
    t.overdue = (status === 'TO_DO' || status === 'ORDERED') && Boolean(t.dueDate && t.dueDate < dateOffset(0));
    return { ...t };
  },
  createOrderTaskFromProduct(productId: number): TaskResponse {
    const p = state.products.find((x) => x.id === productId);
    if (!p) throw new Error('Product not found');
    const d = p.preferredDealerId ? state.dealers.find((x) => x.id === p.preferredDealerId) : null;
    const task: TaskResponse = {
      id: ++state.nextId,
      type: 'ORDER',
      title: `Order ${p.name}${d ? ` from ${d.name}` : ''}`.slice(0, 255),
      description: `Auto-created from low-stock alert (${p.quantityOnHand} ${p.unit} remaining).`,
      status: 'TO_DO',
      priority: p.quantityOnHand === 0 ? 'HIGH' : 'MEDIUM',
      dueDate: dateOffset(2),
      dealerId: d?.id ?? null,
      productId: p.id,
      quantity: Math.max(p.referenceLevel - p.quantityOnHand, 1),
      assigneeId: null,
      overdue: false,
    };
    state.tasks = [task, ...state.tasks];
    return task;
  },
  listNotifications(unseenOnly = false, page = 0, size = 20): PageResponse<NotificationResponse> {
    const list = state.notifications.filter((n) => !unseenOnly || !n.seen);
    return paginate(list, page, size);
  },
  markNotificationSeen(id: number): NotificationResponse {
    const n = state.notifications.find((x) => x.id === id);
    if (!n) throw new Error('Notification not found');
    n.seen = true;
    return { ...n };
  },
  markAllNotificationsSeen(): number {
    let count = 0;
    state.notifications = state.notifications.map((n) => {
      if (!n.seen) {
        count++;
        return { ...n, seen: true };
      }
      return n;
    });
    return count;
  },
  listUsers(): UserResponse[] {
    return [...state.users];
  },
  createUser(req: { name: string; email: string; password: string; role: Role }): UserResponse {
    if (req.role === 'OWNER') throw new Error('A business has one owner');
    const nameErr = validateName(req.name, 'User name');
    if (nameErr) throw new Error(nameErr);
    const emailErr = validateEmail(req.email);
    if (emailErr) throw new Error(emailErr);
    const pwErr = validateNewPassword(req.password, req.email);
    if (pwErr) throw new Error(pwErr);
    if (state.users.some((u) => u.email.toLowerCase() === req.email.trim().toLowerCase())) {
      throw new Error('An account with this email already exists');
    }
    const created: UserResponse = {
      id: ++state.nextId,
      name: normalizeName(req.name),
      email: req.email.toLowerCase(),
      role: req.role,
      active: true,
    };
    state.users = [...state.users, created];
    return created;
  },
  updateUser(id: number, req: { name: string; role: Role; active: boolean }): UserResponse {
    const u = state.users.find((x) => x.id === id);
    if (!u) throw new Error('User not found');
    if (u.role === 'OWNER') throw new Error('The owner account cannot be changed here');
    if (req.role === 'OWNER') throw new Error('A business has one owner');
    const nameErr = validateName(req.name, 'User name');
    if (nameErr) throw new Error(nameErr);
    u.name = normalizeName(req.name);
    u.role = req.role;
    u.active = req.active;
    return { ...u };
  },
  salesReport(from?: string, to?: string): SalesReportResponse {
    const start = from ? new Date(from) : new Date(Date.now() - 30 * 86400_000);
    const end = to ? new Date(to) : new Date(Date.now() + 86400_000);
    const matching = state.sales.filter(
      (s) => s.status === 'COMPLETED' && new Date(s.soldAt) >= start && new Date(s.soldAt) < end
    );
    let netRevenue = 0;
    let discounts = 0;
    let cogs = 0;
    let collected = 0;
    let refunded = 0;
    let itemsSold = 0;
    for (const s of matching) {
      netRevenue += s.total;
      discounts += s.discount;
      collected += s.amountPaid;
      refunded += s.refundedAmount;
      for (const i of s.items) {
        const netQty = Math.max(0, i.quantity - i.qtyReturned);
        itemsSold += netQty;
        cogs += (s.itemCosts[i.id] ?? 0) * netQty;
      }
    }
    const grossRevenue = netRevenue + discounts;
    const grossProfit = netRevenue - cogs;
    const grossMarginPct = netRevenue > 0 ? Number(((grossProfit / netRevenue) * 100).toFixed(2)) : 0;
    return {
      from: start.toISOString(),
      to: end.toISOString(),
      saleCount: matching.length,
      itemsSold,
      grossRevenue: Number(grossRevenue.toFixed(2)),
      discounts: Number(discounts.toFixed(2)),
      netRevenue: Number(netRevenue.toFixed(2)),
      costOfGoodsSold: Number(cogs.toFixed(2)),
      grossProfit: Number(grossProfit.toFixed(2)),
      grossMarginPct,
      collectedAmount: Number(collected.toFixed(2)),
      outstandingAmount: Number(Math.max(0, netRevenue - collected).toFixed(2)),
      refundedAmount: Number(refunded.toFixed(2)),
    };
  },
  getAnalysis(): BusinessAnalysisResponse {
    recomputeDealerBalances();
    const active = state.products.filter((p) => p.active);
    const completed = state.sales.filter((s) => s.status === 'COMPLETED');
    let rev = 0;
    let cogs = 0;
    let collected = 0;
    let units = 0;
    const byProd = new Map<number, { productId: number; productName: string; unitsSold: number; revenue: number; profit: number }>();

    for (const s of completed) {
      rev += s.total;
      collected += s.amountPaid;
      for (const i of s.items) {
        const netQty = Math.max(0, i.quantity - i.qtyReturned);
        if (netQty <= 0) continue;
        units += netQty;
        const lineRev = i.unitPrice * netQty;
        const lineCost = (s.itemCosts[i.id] ?? 0) * netQty;
        cogs += lineCost;
        const cur = byProd.get(i.productId) ?? { productId: i.productId, productName: i.productName, unitsSold: 0, revenue: 0, profit: 0 };
        cur.unitsSold += netQty;
        cur.revenue += lineRev;
        cur.profit += lineRev - lineCost;
        byProd.set(i.productId, cur);
      }
    }

    const profit = rev - cogs;
    const margin = rev > 0 ? Number(((profit / rev) * 100).toFixed(2)) : 0;
    const collectionRate = rev > 0 ? Number(((collected / rev) * 100).toFixed(2)) : 100;
    const stockValue = active.reduce((a, p) => a + p.costPrice * p.quantityOnHand, 0);
    const expiringProds = active.filter((p) => p.expired || p.expiringSoon);
    const expiringStockValue = expiringProds.reduce((a, p) => a + p.costPrice * p.quantityOnHand, 0);
    const lowCount = active.filter((p) => p.lowStock).length;
    const outCount = active.filter((p) => p.quantityOnHand === 0).length;
    const receivables = completed.reduce((a, s) => a + s.balance, 0);
    const payables = state.dealers.reduce((a, d) => a + d.outstandingBalance, 0);
    const topProducts = [...byProd.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    const score = Math.max(15, Math.min(100, 82 - outCount * 6 - expiringProds.length * 3));
    const rating: BusinessAnalysisResponse['rating'] = score >= 80 ? 'THRIVING' : score >= 62 ? 'STABLE' : 'NEEDS_ATTENTION';

    const advice: BusinessAnalysisResponse['advice'] = [];
    if (expiringProds.length > 0) {
      advice.push({
        priority: 'HIGH',
        category: 'EXPIRY',
        title: `Protect ₦${expiringStockValue.toLocaleString()} in stock expiring within 1 year`,
        detail: `${expiringProds.length} product(s) entered the 1-year expiry window. Run a 10–15% bundle discount to turn them into cash well ahead of expiry.`,
        actionLabel: 'Inspect Expiring Items',
        actionPath: '/products?filter=expiring',
      });
    }
    if (outCount > 0) {
      advice.push({
        priority: 'HIGH',
        category: 'STOCK',
        title: `Restock ${outCount} out-of-stock product(s) immediately`,
        detail: 'Zero-stock items cause silent lost sales. Create a supplier order task right away so regulars stay loyal.',
        actionLabel: 'Restock Now',
        actionPath: '/products?filter=out',
      });
    }
    if (receivables > 0) {
      advice.push({
        priority: 'MEDIUM',
        category: 'CASHFLOW',
        title: `Follow up on ₦${receivables.toLocaleString()} in customer credit`,
        detail: `Collection rate is ${collectionRate}%. Download and share PDF receipts with credit buyers to settle balances faster.`,
        actionLabel: 'Collect Balances',
        actionPath: '/sales',
      });
    }
    if (topProducts.length > 0) {
      const star = topProducts[0];
      advice.push({
        priority: 'TIP',
        category: 'REVENUE',
        title: `Protect stock on #1 seller: ${star.productName}`,
        detail: `Generated ₦${star.revenue.toLocaleString()} (${star.unitsSold} units, ₦${star.profit.toLocaleString()} profit). Keep it well above your ${state.settings.defaultLowStockPct}% alert level.`,
        actionLabel: 'View Reports',
        actionPath: '/reports',
      });
    }

    return {
      generatedAt: new Date().toISOString(),
      businessName: state.settings.name,
      currency: 'NGN',
      healthScore: score,
      rating,
      headline: `Steady operations — ₦${rev.toLocaleString()} in recent sales with ${margin}% gross margin.`,
      summary: `${state.settings.name} completed ${completed.length} sale(s) totaling ₦${rev.toLocaleString()} with ₦${profit.toLocaleString()} in gross profit (${margin}% margin). Active stock on hand is valued at ₦${stockValue.toLocaleString()}, with ₦${expiringStockValue.toLocaleString()} across ${expiringProds.length} item(s) inside the 1-year expiry window.`,
      revenueLast30Days: rev,
      revenuePrevious30Days: Math.round(rev * 0.88),
      revenueGrowthPct: 13.6,
      grossProfitLast30Days: profit,
      grossMarginPct: margin,
      salesCountLast30Days: completed.length,
      unitsSoldLast30Days: units,
      stockValue,
      expiringStockValue,
      activeSkuCount: active.length,
      lowStockSkuCount: lowCount,
      outOfStockSkuCount: outCount,
      expiringSkuCount: expiringProds.length,
      customerReceivables: receivables,
      dealerPayables: payables,
      collectionRatePct: collectionRate,
      topProducts,
      advice,
    };
  },

  listFeedback(): FeedbackResponse[] {
    return [...state.feedback].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  submitFeedback(req: FeedbackRequest): FeedbackResponse {
    if (req.type === 'REVIEW' && !req.rating) {
      throw new Error('Please select a 1 to 5 star rating for your review');
    }
    if (!req.subject.trim() || req.subject.trim().length < 3) {
      throw new Error('Subject must be at least 3 characters');
    }
    if (!req.message.trim() || req.message.trim().length < 10) {
      throw new Error('Please share at least 10 characters of detail');
    }
    const cur = this.getCurrentUser();
    const item: FeedbackResponse = {
      id: state.nextId++,
      type: req.type,
      category: req.category?.trim() || null,
      rating: req.rating ?? null,
      subject: req.subject.trim(),
      message: req.message.trim(),
      authorName: cur.name,
      status: 'RECEIVED',
      adminReply: null,
      repliedAt: null,
      createdAt: new Date().toISOString(),
    };
    state.feedback.unshift(item);
    return item;
  },
};
