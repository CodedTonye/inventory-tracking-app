export type Role = 'OWNER' | 'MANAGER' | 'STAFF';
export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
export type MovementType = 'OPENING' | 'PURCHASE' | 'SALE' | 'RETURN' | 'ADJUSTMENT' | 'TRANSFER_IN' | 'TRANSFER_OUT';
export type PurchaseStatus = 'DRAFT' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
export type SaleStatus = 'COMPLETED' | 'RETURNED' | 'VOIDED';
export type TaskType = 'GENERAL' | 'ORDER' | 'PAYMENT' | 'STOCK_COUNT';
export type TaskStatus = 'TO_DO' | 'ORDERED' | 'DONE' | 'CANCELLED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type NotificationType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'EXPIRING_SOON' | 'EXPIRED';
export type FeedbackType = 'REVIEW' | 'COMPLAINT' | 'SUGGESTION';
export type FeedbackStatus = 'RECEIVED' | 'UNDER_REVIEW' | 'RESOLVED';

export interface PageResponse<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

export interface UserResponse {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: UserResponse;
}

export interface SettingsResponse {
  id: number;
  name: string;
  currency: string;
  timezone: string;
  defaultLowStockPct: number;
}

export interface DashboardResponse {
  salesToday: number;
  salesThisMonth: number;
  stockValue: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  expiringProducts: number;
  owedToDealers: number;
  owedByCustomers: number;
  openTasks: number;
  overdueTasks: number;
  unseenNotifications: number;
}

export interface ProductResponse {
  id: number;
  sku: string;
  name: string;
  unit: string;
  category: string | null;
  costPrice: number;
  sellingPrice: number;
  quantityOnHand: number;
  referenceLevel: number;
  reorderPct: number | null;
  lowStockThreshold: number;
  lowStock: boolean;
  preferredDealerId: number | null;
  expiryDate: string | null;
  expiringSoon: boolean;
  expired: boolean;
  daysUntilExpiry: number | null;
  deletedAt?: string | null;
  daysLeftInTrash?: number | null;
  active: boolean;
}

export interface ProductRequest {
  sku?: string;
  name: string;
  unit?: string;
  category?: string;
  costPrice: number;
  sellingPrice: number;
  referenceLevel?: number | null;
  reorderPct?: number | null;
  preferredDealerId?: number | null;
  openingQuantity?: number | null;
  expiryDate?: string | null;
}

export interface MovementResponse {
  id: number;
  productId: number;
  type: MovementType;
  quantityChange: number;
  quantityAfter: number;
  referenceType: string | null;
  referenceId: number | null;
  reason: string | null;
  createdBy: number | null;
  createdAt: string;
}

export interface AdjustmentRequest {
  productId: number;
  delta: number;
  reason: string;
}

export interface DealerResponse {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  paymentTerms: string | null;
  notes: string | null;
  outstandingBalance: number;
}

export interface DealerRequest {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  paymentTerms?: string;
  notes?: string;
}

export interface PurchaseSummary {
  id: number;
  dealerId: number;
  dealerName: string;
  refNo: string | null;
  status: PurchaseStatus;
  orderDate: string;
  total: number;
  amountPaid: number;
  balance: number;
}

export interface PurchaseResponse extends PurchaseSummary {
  receivedDate: string | null;
  items: {
    id: number;
    productId: number;
    productName: string;
    qtyOrdered: number;
    qtyReceived: number;
    unitCost: number;
  }[];
  payments: {
    id: number;
    amount: number;
    method: PaymentMethod;
    paidAt: string;
  }[];
}

export interface ReceivablePurchaseResponse {
  id: number;
  dealerId: number;
  dealerName: string;
  refNo: string | null;
  status: PurchaseStatus;
  orderDate: string;
  items: {
    id: number;
    productId: number;
    productName: string;
    qtyOrdered: number;
    qtyReceived: number;
    qtyRemaining: number;
  }[];
}

export interface PurchaseRequest {
  dealerId: number;
  refNo?: string;
  orderDate?: string;
  items: { productId: number; quantity: number; unitCost?: number | null }[];
}

export interface ReceiveRequest {
  lines: { itemId: number; quantity: number }[];
}

export interface SaleSummary {
  id: number;
  receiptNo: string;
  customerName: string | null;
  status: SaleStatus;
  total: number;
  amountPaid: number;
  balance: number;
  soldAt: string;
}

export interface SaleResponse extends SaleSummary {
  discount: number;
  refundedAmount: number;
  voidReason: string | null;
  items: {
    id: number;
    productId: number;
    productName: string;
    quantity: number;
    qtyReturned: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  payments: {
    id: number;
    amount: number;
    method: PaymentMethod;
    paidAt: string;
  }[];
}

export interface SaleRequest {
  customerName?: string;
  discount?: number | null;
  paymentMethod?: PaymentMethod | null;
  amountPaid?: number | null;
  items: { productId: number; quantity: number; unitPrice?: number | null }[];
}

export interface ReturnRequest {
  reason: string;
  lines: { itemId: number; quantity: number }[];
}

export interface PaymentRequest {
  amount: number;
  method: PaymentMethod;
}

export interface TaskResponse {
  id: number;
  type: TaskType;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  dealerId: number | null;
  productId: number | null;
  quantity: number | null;
  assigneeId: number | null;
  overdue: boolean;
}

export interface TaskRequest {
  type: TaskType;
  title: string;
  description?: string;
  priority?: Priority;
  dueDate?: string | null;
  dealerId?: number | null;
  productId?: number | null;
  quantity?: number | null;
  assigneeId?: number | null;
}

export interface NotificationResponse {
  id: number;
  productId: number | null;
  type: NotificationType;
  message: string;
  seen: boolean;
  createdAt: string;
}

export interface SalesReportResponse {
  from: string;
  to: string;
  saleCount: number;
  itemsSold: number;
  grossRevenue: number;
  discounts: number;
  netRevenue: number;
  costOfGoodsSold: number;
  grossProfit: number;
  grossMarginPct: number;
  collectedAmount: number;
  outstandingAmount: number;
  refundedAmount: number;
}

export interface BusinessAnalysisResponse {
  generatedAt: string;
  businessName: string;
  currency: string;
  healthScore: number;
  rating: 'THRIVING' | 'STABLE' | 'NEEDS_ATTENTION' | 'AT_RISK';
  headline: string;
  summary: string;
  revenueLast30Days: number;
  revenuePrevious30Days: number;
  revenueGrowthPct: number;
  grossProfitLast30Days: number;
  grossMarginPct: number;
  salesCountLast30Days: number;
  unitsSoldLast30Days: number;
  stockValue: number;
  expiringStockValue: number;
  activeSkuCount: number;
  lowStockSkuCount: number;
  outOfStockSkuCount: number;
  expiringSkuCount: number;
  customerReceivables: number;
  dealerPayables: number;
  collectionRatePct: number;
  topProducts: {
    productId: number;
    productName: string;
    unitsSold: number;
    revenue: number;
    profit: number;
  }[];
  advice: {
    priority: 'HIGH' | 'MEDIUM' | 'TIP';
    category: 'EXPIRY' | 'STOCK' | 'REVENUE' | 'CASHFLOW' | 'MARGIN';
    title: string;
    detail: string;
    actionLabel: string;
    actionPath: string;
  }[];
}

export interface FeedbackRequest {
  type: FeedbackType;
  category?: string;
  rating?: number | null;
  subject: string;
  message: string;
}

export interface FeedbackResponse {
  id: number;
  type: FeedbackType;
  category: string | null;
  rating: number | null;
  subject: string;
  message: string;
  authorName: string;
  status: FeedbackStatus;
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface AdminFeedbackItem extends FeedbackResponse {
  businessId: number;
  businessName: string;
  authorEmail: string | null;
}

export interface AdminFeedbackResponse {
  totalCount: number;
  averageRating: number | null;
  openComplaints: number;
  items: AdminFeedbackItem[];
}

export interface ProblemDetail {
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string>;
}
