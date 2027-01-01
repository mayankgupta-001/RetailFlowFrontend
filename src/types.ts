export interface Product {
  id: number;
  name: string;
  barcode: string;
  sellingPrice: number;
  costPrice: number | null;
  stock: number;
  minStock: number;
  category: string | null;
  // GST rate baked into the tax-inclusive sellingPrice, plus the HSN
  // code printed on tax invoices. Rates default to 0 (no GST).
  taxRate: number;
  // GST rate baked into the tax-inclusive costPrice. It is independent
  // of the selling-side rate.
  purchaseTaxRate: number;
  // Whether purchase GST is recoverable as input tax credit. When true,
  // COGS uses the GST-exclusive cost; otherwise the full inclusive cost.
  itcEligible: boolean;
  hsnCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductRequest {
  name: string;
  barcode?: string;
  sellingPrice: number;
  costPrice?: number;
  stock: number;
  minStock: number;
  category?: string;
  taxRate?: number;
  purchaseTaxRate?: number;
  itcEligible?: boolean;
  hsnCode?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type PaymentMethod = "CASH" | "UPI" | "CARD";

export interface CheckoutPaymentRequest {
  method: PaymentMethod;
  amount: number;
}

export interface SalePaymentResponse {
  id: number;
  method: PaymentMethod;
  amount: number;
  createdAt: string;
}

export interface SaleItemResponse {
  id: number;
  productId: number;
  productName: string;
  barcode: string;
  price: number;
  // Snapshot of the product's cost price at checkout. Null on lines
  // recorded before margin tracking existed, and on cashier-facing
  // invoice reads (the admin report is the only caller that gets it).
  costPrice: number | null;
  // Purchase-side GST snapshot, same admin-only exposure as costPrice.
  // purchaseTaxRate is the rate baked into costPrice, and itcEligible
  // says whether that input GST was recoverable for this sale.
  purchaseTaxRate: number | null;
  itcEligible: boolean | null;
  quantity: number;
  subtotal: number;
  // Snapshot taken at checkout. Null on sales recorded before GST
  // support existed, which is why the receipt skips the tax block.
  taxRate: number | null;
  hsnCode: string | null;
  taxableAmount: number | null;
  taxAmount: number | null;
  cgstAmount: number | null;
  sgstAmount: number | null;
  // Approved returns remove units and money from this line. Pending
  // requests reserve them without changing what the customer paid yet.
  returnedQuantity: number;
  pendingReturnQuantity: number;
  refundedAmount: number;
  refundedTaxableAmount: number;
  refundedTaxAmount: number;
  refundedCgstAmount: number;
  refundedSgstAmount: number;
  restockedQuantity: number;
}

export interface SaleResponse {
  id: number;
  invoiceNumber: string;
  subtotal: number;
  discount: number;
  total: number;
  taxableAmount: number | null;
  taxAmount: number | null;
  cgstAmount: number | null;
  sgstAmount: number | null;
  // Cached return totals so reports can be shown net of refunds without
  // a second request. returned* is approved; pending* is reserved.
  returnedTotal: number;
  pendingReturnTotal: number;
  refundedTaxableAmount: number;
  refundedTaxAmount: number;
  refundedCgstAmount: number;
  refundedSgstAmount: number;
  // Legacy summary field: the method for a single-method sale, or null when
  // the sale was split across multiple methods. Prefer `payments`.
  paymentMethod: PaymentMethod | null;
  // Every persisted tender entry in creation order. Empty for legacy
  // zero-total sales that recorded no money movement.
  payments: SalePaymentResponse[];
  // Username of the cashier who completed the sale. Null on sales
  // recorded before cashier attribution existed.
  soldBy: string | null;
  createdAt: string;
  items: SaleItemResponse[];
  voided: boolean;
}

export type RefundMethod = "CASH" | "UPI" | "CARD" | "ORIGINAL";

export type SaleReturnStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface ReturnItemResponse {
  id: number;
  saleItemId: number;
  productId: number | null;
  productName: string;
  barcode: string;
  quantity: number;
  refundAmount: number;
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
}

export interface SaleReturnResponse {
  id: number;
  returnNumber: string;
  creditNoteNumber: string | null;
  saleId: number;
  invoiceNumber: string;
  status: SaleReturnStatus;
  reason: string | null;
  refundMethod: RefundMethod;
  restocked: boolean;
  refundAmount: number;
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  createdBy: string | null;
  createdAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  items: ReturnItemResponse[];
}

export interface CreateReturnItemRequest {
  saleItemId: number;
  quantity: number;
}

export interface CreateReturnRequest {
  items: CreateReturnItemRequest[];
  reason?: string;
  refundMethod: RefundMethod;
  // Omit to keep the default (true). Set false for damaged goods that
  // are refunded but not put back on the shelf.
  restocked?: boolean;
}

// ---- Returns report ----

export interface ReturnsReportSummary {
  totalReturns: number;
  approvedReturns: number;
  pendingReturns: number;
  rejectedReturns: number;
  refundedUnits: number;
  // Approved units that were refunded but not restocked.
  damagedUnits: number;
  // Damaged units whose sale line carried a cost snapshot.
  damagedCostedUnits: number;
  refundTotal: number;
  refundedTaxable: number;
  refundedTax: number;
  damagedRefundTotal: number;
  // Cost of the damaged units; the margin the shop does not recover.
  damagedCost: number;
  soldUnits: number;
  // Null when nothing was sold in the window.
  returnRatePct: number | null;
}

export interface ReturnsReportMethodBreakdown {
  method: RefundMethod;
  returns: number;
  units: number;
  refundAmount: number;
}

export interface ReturnsReportReasonBreakdown {
  reason: string;
  returns: number;
  units: number;
  refundAmount: number;
}

export interface ReturnsReportProductBreakdown {
  productId: number | null;
  productName: string;
  returnedUnits: number;
  soldUnits: number;
  refundAmount: number;
  damagedUnits: number;
  damagedCost: number;
  returnRatePct: number | null;
}

export interface ReturnsReportCashierBreakdown {
  cashier: string;
  returns: number;
  approvedReturns: number;
  pendingReturns: number;
  rejectedReturns: number;
  refundAmount: number;
}

export interface ReturnsReportDayBreakdown {
  // LocalDate serialized as YYYY-MM-DD.
  date: string;
  returns: number;
  units: number;
  refundAmount: number;
}

export interface ReturnsReportResponse {
  from: string;
  to: string;
  summary: ReturnsReportSummary;
  byMethod: ReturnsReportMethodBreakdown[];
  byReason: ReturnsReportReasonBreakdown[];
  byProduct: ReturnsReportProductBreakdown[];
  byCashier: ReturnsReportCashierBreakdown[];
  byDay: ReturnsReportDayBreakdown[];
}

// Shape returned by paginated backend endpoints (e.g. GET /api/sales).
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export type DiscountType = "FIXED" | "PERCENTAGE";

// Scheduled discount managed by admins. A discount is applicable only
// when active is true and now is within [startAt, endAt].
export interface Discount {
  id: number;
  name: string;
  type: DiscountType;
  value: number;
  startAt: string;
  endAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDiscountRequest {
  name: string;
  type: DiscountType;
  value: number;
  startAt: string;
  endAt: string;
  active?: boolean;
}

export interface UpdateProductRequest {
  name: string;
  sellingPrice: number;
  costPrice?: number;
  minStock: number;
  category?: string;
  // Omitting taxRate keeps the stored rate on the backend, so an older
  // client can't silently zero a product's GST.
  taxRate?: number;
  // Same null-keeps-stored-value rule for purchase GST and ITC.
  purchaseTaxRate?: number;
  itcEligible?: boolean;
  hsnCode?: string;
}

export type InventoryTransactionType =
  | "STOCK_IN"
  | "STOCK_OUT"
  | "ADJUSTMENT"
  // Returned units that were refunded but deliberately not restocked.
  | "DAMAGE";

export interface StockAdjustmentRequest {
  productId: number;
  type: InventoryTransactionType;
  quantity: number;
  reason?: string;
}

export interface InventoryLogResponse {
  id: number;
  productId: number;
  type: InventoryTransactionType;
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string | null;
  createdAt: string;
}

export type Role = "ADMIN" | "CASHIER";

export interface AuthUser {
  username: string;
  role: Role;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  username: string;
  role: Role;
}

export interface RegisterRequest {
  username: string;
  password: string;
  role: Role;
}

// Admin-only team listing. Mirrors the backend UserResponse, which never
// includes password material.
export interface UserSummary {
  id: number;
  username: string;
  role: Role;
}

// PUT /api/users/{id}. Username and role are required. Omitting the
// password (or sending a blank value) keeps the stored password hash;
// a non-blank password must be at least 6 characters.
export interface UpdateUserRequest {
  username: string;
  role: Role;
  password?: string;
}

// Store identity printed on receipts. gstRegistered is derived by the
// backend from GSTIN presence, so the UI never re-implements that rule.
export interface StoreSettings {
  id: number;
  shopName: string;
  address: string | null;
  phone: string | null;
  stateCode: string | null;
  gstin: string | null;
  gstRegistered: boolean;
  updatedAt: string;
}

export interface UpdateStoreSettingsRequest {
  shopName: string;
  address?: string;
  phone?: string;
  stateCode?: string;
  gstin?: string;
}

// Public demo workspace status. The credentials are intentionally sent
// to anonymous visitors so the login page can advertise the demo. There
// is no reset interval because the owner clears the workspace manually.
export interface DemoStatus {
  enabled: boolean;
  username: string | null;
  password: string | null;
  writesEnabled: boolean;
  // True only for the owner account (ADMIN_USERNAME), computed by the
  // backend from the bearer token.
  canManage: boolean;
}

export interface DemoResetResult {
  message: string;
  products: number;
  sales: number;
  returns: number;
  discounts: number;
  users: number;
  durationMs: number;
  resetAt: string;
}