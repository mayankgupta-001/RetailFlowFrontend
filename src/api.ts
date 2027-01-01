import type {
  CheckoutPaymentRequest,
  CreateProductRequest,
  CreateDiscountRequest,
  CreateReturnRequest,
  DemoResetResult,
  DemoStatus,
  Discount,
  InventoryLogResponse,
  LoginRequest,
  LoginResponse,
  PageResponse,
  PaymentMethod,
  Product,
  RegisterRequest,
  ReturnsReportResponse,
  SaleResponse,
  SaleReturnResponse,
  SaleReturnStatus,
  StockAdjustmentRequest,
  StoreSettings,
  UpdateProductRequest,
  UpdateStoreSettingsRequest,
  UpdateUserRequest,
  UserSummary,
} from "./types";
import { clearSession, getToken } from "./auth/tokenStorage";
import { notifyReturnsChanged } from "./utils/returns";

const BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    clearSession();
    if (window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  }

  return res;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) message = body.error;
    } catch {
      // response body wasn't JSON — keep the default message
    }
    throw new Error(message);
  }
  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  // Several endpoints succeed with an empty body (for example the 201
  // returned by /api/auth/register). Parsing those as JSON throws even
  // though the request succeeded, so treat an empty body as no payload.
  const text = await response.text();

  if (!text.trim()) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}

// ---- Auth ----

export async function login(request: LoginRequest): Promise<LoginResponse> {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<LoginResponse>(res);
}

export async function register(request: RegisterRequest): Promise<void> {
  const res = await apiFetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<void>(res);
}

// ---- Users ----

// ADMIN only. Returns every account so the users page can list the team.
export async function getUsers(): Promise<UserSummary[]> {
  const res = await apiFetch("/api/users");
  return handleResponse<UserSummary[]>(res);
}

// ADMIN only. Updates an account's username, role and optionally its
// password. A blank/omitted password keeps the existing hash. Returns the
// updated account without any password material.
export async function updateUser(
  id: number,
  request: UpdateUserRequest
): Promise<UserSummary> {
  const res = await apiFetch(`/api/users/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<UserSummary>(res);
}

// ---- Store settings ----

// Readable by any logged-in user because the cashier's receipt needs the
// shop name and GSTIN. Editing is ADMIN-only and will 403 for cashiers.
export async function getStoreSettings(): Promise<StoreSettings> {
  const res = await apiFetch("/api/settings/store");
  return handleResponse<StoreSettings>(res);
}

export async function updateStoreSettings(
  request: UpdateStoreSettingsRequest
): Promise<StoreSettings> {
  const res = await apiFetch("/api/settings/store", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<StoreSettings>(res);
}

// ---- Products ----

export interface GetProductsParams {
  query?: string;
  category?: string;
  page?: number;
  size?: number;
}

// Paginated catalogue used by the products page. `query` matches name,
// barcode or category; `category` narrows to one category.
export async function getProductsPage(
  params: GetProductsParams = {}
): Promise<PageResponse<Product>> {
  const search = new URLSearchParams();

  if (params.query) search.set("query", params.query);
  if (params.category && params.category !== "All") {
    search.set("category", params.category);
  }

  search.set("page", String(params.page ?? 0));
  search.set("size", String(params.size ?? 20));

  // Stock counts move on every sale; never serve this from the HTTP cache.
  const res = await apiFetch(`/api/products?${search.toString()}`, {
    cache: "no-store",
  });
  return handleResponse<PageResponse<Product>>(res);
}

// The rest of the app (checkout, dashboard, inventory) needs the whole
// catalogue in memory, so walk every page at the maximum page size.
export async function getProducts(): Promise<Product[]> {
  const allProducts: Product[] = [];

  let page = 0;
  let totalPages = 1;

  while (page < totalPages) {
    const data = await getProductsPage({ page, size: 100 });

    allProducts.push(...data.content);
    totalPages = data.totalPages;
    page += 1;
  }

  return allProducts;
}

export async function createProduct(request: CreateProductRequest): Promise<Product> {
  const res = await apiFetch("/api/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<Product>(res);
}

export async function updateProduct(
  id: number,
  request: UpdateProductRequest
): Promise<Product> {
  const res = await apiFetch(`/api/products/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<Product>(res);
}

export async function deleteProduct(id: number): Promise<void> {
  const res = await apiFetch(`/api/products/${id}`, { method: "DELETE" });
  return handleResponse<void>(res);
}

export async function getProductByBarcode(barcode: string): Promise<Product> {
  const res = await apiFetch(`/api/products/barcode/${encodeURIComponent(barcode)}`);
  return handleResponse<Product>(res);
}

// ---- Inventory ----

export async function adjustStock(request: StockAdjustmentRequest): Promise<void> {
  const res = await apiFetch("/api/inventory/adjust", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<void>(res);
}

export interface GetInventoryLogsParams {
  page?: number;
  size?: number;
}

export async function getInventoryLogs(
  productId: number,
  params: GetInventoryLogsParams = {}
): Promise<PageResponse<InventoryLogResponse>> {
  const search = new URLSearchParams({
    page: String(params.page ?? 0),
    size: String(params.size ?? 20),
  });

  const res = await apiFetch(
    `/api/inventory/logs/product/${productId}?${search.toString()}`
  );
  return handleResponse<PageResponse<InventoryLogResponse>>(res);
}

// ---- Discounts ----

export interface GetDiscountsParams {
  page?: number;
  size?: number;
}

// Paginated list for the discounts management page.
export async function getDiscountsPage(
  params: GetDiscountsParams = {}
): Promise<PageResponse<Discount>> {
  const search = new URLSearchParams({
    page: String(params.page ?? 0),
    size: String(params.size ?? 20),
  });

  const res = await apiFetch(`/api/discounts?${search.toString()}`);
  return handleResponse<PageResponse<Discount>>(res);
}

// Reads are open to any logged-in user (the checkout screen lists
// applicable discounts); mutations are ADMIN-only and will 403 for
// cashiers. Checkout and the dashboard need every discount to decide
// which one is currently applicable, so walk every page.
export async function listDiscounts(): Promise<Discount[]> {
  const allDiscounts: Discount[] = [];

  let page = 0;
  let totalPages = 1;

  while (page < totalPages) {
    const data = await getDiscountsPage({ page, size: 100 });

    allDiscounts.push(...data.content);
    totalPages = data.totalPages;
    page += 1;
  }

  return allDiscounts;
}

export async function createDiscount(
  request: CreateDiscountRequest
): Promise<Discount> {
  const res = await apiFetch("/api/discounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<Discount>(res);
}

export async function updateDiscount(
  id: number,
  request: CreateDiscountRequest
): Promise<Discount> {
  const res = await apiFetch(`/api/discounts/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return handleResponse<Discount>(res);
}

export async function setDiscountStatus(
  id: number,
  active: boolean
): Promise<Discount> {
  const res = await apiFetch(`/api/discounts/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ active }),
  });
  return handleResponse<Discount>(res);
}

export async function deleteDiscount(id: number): Promise<void> {
  const res = await apiFetch(`/api/discounts/${id}`, { method: "DELETE" });
  if (!res.ok) {
    let message = `Failed to delete discount (status ${res.status})`;
    try {
      const body = await res.json();
      if (body && typeof body.error === "string") {
        message = body.error;
      }
    } catch {
      // Response body was not JSON; keep the generic message.
    }
    throw new Error(message);
  }
}

// ---- Sales ----
export async function checkout(
  items: { productId: number; quantity: number }[],
  discount: number,
  payment: PaymentMethod | CheckoutPaymentRequest[],
  discountId?: number,
  idempotencyKey?: string
): Promise<SaleResponse> {
  // A scheduled discount is referenced by ID and the backend resolves
  // its value; a manual discount is a plain amount. The two are
  // mutually exclusive (the backend rejects combining them).
  const body: Record<string, unknown> = {
    items,
    discount,
  };

  // Explicit split entries are authoritative on the backend. Single
  // payment keeps the legacy field so older workflows stay unchanged.
  if (Array.isArray(payment)) {
    body.payments = payment;
  } else {
    body.paymentMethod = payment;
  }

  if (discountId !== undefined) {
    body.discountId = discountId;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  // Retrying the same cart with the same key is safe: the backend
  // returns the original sale instead of charging it twice.
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const res = await apiFetch("/api/sales/checkout", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return handleResponse<SaleResponse>(res);
}

export async function getSaleByInvoiceNumber(invoiceNumber: string): Promise<SaleResponse> {
  const res = await apiFetch(`/api/sales/invoice/${encodeURIComponent(invoiceNumber)}`);
  return handleResponse<SaleResponse>(res);
}

// Open to ADMIN and CASHIER. Returns the 20 newest sales whose invoice number
// contains the query (an empty query returns the 20 most recent sales).
export async function lookupSales(query: string): Promise<SaleResponse[]> {
  const params = new URLSearchParams({ query });
  const res = await apiFetch(`/api/sales/lookup?${params.toString()}`);
  return handleResponse<SaleResponse[]>(res);
}

function formatLocalDateTime(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

// ADMIN only. The backend paginates this endpoint (each request is
// bounded), so we fetch every page and return one flat array. This
// keeps the report totals (revenue, sale count, top products, CSV
// export) complete without any changes to SalesReportPage.
export async function getSalesBetween(from: Date, to: Date): Promise<SaleResponse[]> {
  const allSales: SaleResponse[] = [];

  let page = 0;
  let totalPages = 1;

  while (page < totalPages) {
    const params = new URLSearchParams({
      from: formatLocalDateTime(from),
      to: formatLocalDateTime(to),
      page: String(page),
      size: "100",
    });

    const res = await apiFetch(`/api/sales?${params.toString()}`);
    const data = await handleResponse<PageResponse<SaleResponse>>(res);

    allSales.push(...data.content);
    totalPages = data.totalPages;
    page += 1;
  }

  return allSales;
}

// ADMIN only.
export async function voidSale(id: number): Promise<SaleResponse> {
  const res = await apiFetch(`/api/sales/${id}/void`, { method: "POST" });
  return handleResponse<SaleResponse>(res);
}

// ---- Returns & refunds ----

// Any signed-in user. A cashier's request is created PENDING and waits
// for an admin; an admin's request is approved immediately by the backend.
// The optional key makes a retry return the original request instead of
// reserving the same units twice.
export async function createReturn(
  saleId: number,
  request: CreateReturnRequest,
  idempotencyKey?: string
): Promise<SaleReturnResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const res = await apiFetch(`/api/sales/${saleId}/returns`, {
    method: "POST",
    headers,
    body: JSON.stringify(request),
  });

  const result = await handleResponse<SaleReturnResponse>(res);
  notifyReturnsChanged();
  return result;
}

// Any signed-in user. Returns for one invoice, newest first.
export async function getReturnsForSale(
  saleId: number
): Promise<SaleReturnResponse[]> {
  const res = await apiFetch(`/api/sales/${saleId}/returns`, {
    cache: "no-store",
  });
  return handleResponse<SaleReturnResponse[]>(res);
}

// ADMIN only. Omit status for every return; pass PENDING for the queue.
export interface GetReturnsParams {
  status?: SaleReturnStatus;
  query?: string;
  page?: number;
  size?: number;
}

export async function getReturns(
  params: GetReturnsParams = {}
): Promise<PageResponse<SaleReturnResponse>> {
  const search = new URLSearchParams();

  if (params.status) search.set("status", params.status);
  if (params.query) search.set("query", params.query);

  search.set("page", String(params.page ?? 0));
  search.set("size", String(params.size ?? 20));

  const res = await apiFetch(`/api/returns?${search.toString()}`, {
    cache: "no-store",
  });
  return handleResponse<PageResponse<SaleReturnResponse>>(res);
}

// ADMIN only.
export async function approveReturn(id: number): Promise<SaleReturnResponse> {
  const res = await apiFetch(`/api/returns/${id}/approve`, { method: "POST" });
  const result = await handleResponse<SaleReturnResponse>(res);
  notifyReturnsChanged();
  return result;
}

// ADMIN only. The reason is optional.
export async function rejectReturn(
  id: number,
  reason?: string
): Promise<SaleReturnResponse> {
  const res = await apiFetch(`/api/returns/${id}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  const result = await handleResponse<SaleReturnResponse>(res);
  notifyReturnsChanged();
  return result;
}

// ADMIN only. Refunds by method, reason, product, cashier and day for
// one window. Approved rows drive the money and unit figures; pending
// and rejected rows only contribute to the queue counts.
export async function getReturnsReport(
  from: Date,
  to: Date
): Promise<ReturnsReportResponse> {
  const params = new URLSearchParams({
    from: formatLocalDateTime(from),
    to: formatLocalDateTime(to),
  });

  const res = await apiFetch(`/api/returns/report?${params.toString()}`, {
    cache: "no-store",
  });
  return handleResponse<ReturnsReportResponse>(res);
}

// ADMIN only. The full return list for a window (not paginated) so the
// frontend can build a CSV that matches the report. The optional status
// narrows the file to one queue.
export async function getReturnsForExport(
  from: Date,
  to: Date,
  status?: SaleReturnStatus
): Promise<SaleReturnResponse[]> {
  const params = new URLSearchParams({
    from: formatLocalDateTime(from),
    to: formatLocalDateTime(to),
  });

  if (status) {
    params.set("status", status);
  }

  const res = await apiFetch(`/api/returns/export?${params.toString()}`, {
    cache: "no-store",
  });
  return handleResponse<SaleReturnResponse[]>(res);
}

// ---- Demo workspace ----

// Public: also works before login so the login page can show the demo
// account. No token is required.
export async function getDemoStatus(): Promise<DemoStatus> {
  const res = await apiFetch("/api/demo/status", { cache: "no-store" });
  return handleResponse<DemoStatus>(res);
}

// Owner administrator only. Pausing rejects every mutating request from
// non-owner accounts, including the demo ADMIN, on the server.
export async function setDemoWrites(enabled: boolean): Promise<DemoStatus> {
  const res = await apiFetch("/api/demo/writes", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  return handleResponse<DemoStatus>(res);
}

// Owner administrator only. Manually clears business data and visitor
// accounts; nothing is seeded, and no automatic reset exists.
export async function resetDemoData(): Promise<DemoResetResult> {
  const res = await apiFetch("/api/demo/reset", { method: "POST" });
  return handleResponse<DemoResetResult>(res);
}