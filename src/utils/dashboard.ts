import type {
  PaymentMethod,
  Product,
  ReturnsReportResponse,
  SaleResponse,
} from "../types";
import {
  netItemQuantity,
  netItemSubtotal,
  netSaleTax,
  netSaleTaxable,
  netSaleTotal,
} from "./returns";
import { costBasis } from "./margin";
import {
  allocateSalePayments,
  PAYMENT_METHODS,
} from "./payments";

/*
 * The dashboard deliberately reuses the existing admin endpoints instead
 * of adding a bespoke reporting endpoint. Everything below is derived
 * from the same net-of-refund helpers the reports and analytics pages
 * use, so a number on the dashboard can always be reconciled with them.
 */

export type DashboardRangeKey = "today" | "7d" | "30d" | "90d";

export interface DashboardRangeOption {
  key: DashboardRangeKey;
  label: string;
  shortLabel: string;
  days: number;
}

export const dashboardRanges: DashboardRangeOption[] = [
  { key: "today", label: "Today", shortLabel: "Today", days: 1 },
  { key: "7d", label: "Last 7 days", shortLabel: "7D", days: 7 },
  { key: "30d", label: "Last 30 days", shortLabel: "30D", days: 30 },
  { key: "90d", label: "Last 90 days", shortLabel: "90D", days: 90 },
];

export type TrendBucket = "hour" | "day" | "week";

export interface DashboardWindow {
  from: Date;
  to: Date;
  previousFrom: Date;
  previousTo: Date;
  bucket: TrendBucket;
  days: number;
  rangeKey: DashboardRangeKey;
  /** Human wording for the comparison badge, e.g. "vs previous 7 days". */
  compareLabel: string;
}

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/*
 * The comparison window has the same elapsed length as the current one,
 * so a partially elapsed day or week is never compared with a full one.
 * "Today" specifically compares with the same clock window yesterday.
 */
export function getDashboardWindow(
  rangeKey: DashboardRangeKey,
  now: Date = new Date()
): DashboardWindow {
  const option =
    dashboardRanges.find((range) => range.key === rangeKey) ??
    dashboardRanges[1];

  const to = new Date(now);

  if (option.key === "today") {
    const from = startOfDay(now);
    // Compare with the same clock window yesterday, not with the hours
    // immediately before midnight.
    const previousFrom = addDays(from, -1);
    const previousTo = addDays(to, -1);

    return {
      from,
      to,
      previousFrom,
      previousTo,
      bucket: "hour",
      days: 1,
      rangeKey: option.key,
      compareLabel: "vs same time yesterday",
    };
  }

  const from = addDays(startOfDay(now), -(option.days - 1));
  const duration = Math.max(to.getTime() - from.getTime(), 1);
  const previousTo = new Date(from);
  const previousFrom = new Date(previousTo.getTime() - duration);

  return {
    from,
    to,
    previousFrom,
    previousTo,
    bucket: option.days >= 90 ? "week" : "day",
    days: option.days,
    rangeKey: option.key,
    compareLabel: `vs previous ${option.days} days`,
  };
}

export interface TrendPoint {
  label: string;
  revenue: number;
  profit: number;
  orders: number;
}

export interface HourPoint {
  label: string;
  orders: number;
  revenue: number;
}

export interface PaymentSlice {
  method: PaymentMethod;
  label: string;
  value: number;
  share: number;
}

export interface ProductSlice {
  productId: number;
  name: string;
  units: number;
  revenue: number;
}

export interface CategorySlice {
  name: string;
  units: number;
  revenue: number;
}

export interface ReasonSlice {
  reason: string;
  returns: number;
  refundAmount: number;
}

export interface DashboardMetrics {
  window: DashboardWindow;
  revenue: number;
  previousRevenue: number;
  revenueDelta: number | null;
  orders: number;
  previousOrders: number;
  ordersDelta: number | null;
  averageBasket: number;
  taxCollected: number;
  profit: number;
  grossProfit: number;
  profitDelta: number | null;
  marginPct: number | null;
  costedRevenue: number;
  costCoveragePct: number;
  refundTotal: number;
  previousRefundTotal: number;
  refundDelta: number | null;
  refundedUnits: number;
  pendingReturns: number;
  returnRatePct: number | null;
  damagedCost: number;
  damagedUnits: number;
  trend: TrendPoint[];
  hourly: HourPoint[];
  payments: PaymentSlice[];
  topProducts: ProductSlice[];
  categories: CategorySlice[];
  reasons: ReasonSlice[];
  recentSales: SaleResponse[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function isCostedSale(sale: SaleResponse): boolean {
  return (
    sale.items.length > 0 &&
    sale.items.every(
      (item) => item.costPrice != null && item.taxableAmount != null
    )
  );
}

function saleCost(sale: SaleResponse): number {
  return sale.items.reduce((sum, item) => {
    // ITC-aware cost basis, matching the backend: GST-exclusive cost
    // when input tax credit is claimable, otherwise the full
    // GST-inclusive cost. Applied to net quantity after approved returns.
    const lineCost = costBasis(
      item.costPrice,
      netItemQuantity(item),
      item.purchaseTaxRate,
      item.itcEligible
    );

    return sum + (lineCost ?? 0);
  }, 0);
}

function saleProfit(sale: SaleResponse): number {
  // Both sides are now on the same basis: netSaleTaxable is ex-GST,
  // and saleCost is ex-GST when ITC is eligible. When ITC is not
  // eligible the full GST-inclusive purchase cost is the expense.
  return netSaleTaxable(sale) - saleCost(sale);
}

export function percentChange(
  current: number,
  previous: number
): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12a";
  if (hour === 12) return "12p";
  return hour < 12 ? `${hour}a` : `${hour - 12}p`;
}

function trendBucketCount(window: DashboardWindow): number {
  // "Today" should stop at the current hour; plotting the rest of the
  // day as zero would look like revenue collapsed.
  if (window.bucket === "hour") return Math.max(1, window.to.getHours() + 1);
  if (window.bucket === "week") {
    return Math.max(
      1,
      Math.ceil((window.to.getTime() - window.from.getTime()) / WEEK_MS)
    );
  }
  return Math.max(
    1,
    Math.round(
      (startOfDay(window.to).getTime() - startOfDay(window.from).getTime()) /
        DAY_MS
    ) + 1
  );
}

function trendIndex(date: Date, window: DashboardWindow): number {
  if (window.bucket === "hour") return date.getHours();

  const dayDiff = Math.round(
    (startOfDay(date).getTime() - startOfDay(window.from).getTime()) / DAY_MS
  );

  if (window.bucket === "week") return Math.floor(dayDiff / 7);
  return dayDiff;
}

function trendLabel(
  index: number,
  window: DashboardWindow,
  bucketCount: number
): string {
  if (window.bucket === "hour") return formatHourLabel(index);

  const start =
    window.bucket === "week"
      ? new Date(window.from.getTime() + index * WEEK_MS)
      : addDays(window.from, index);

  if (window.bucket === "week") {
    return start.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
    });
  }

  // Seven daily points read best as weekdays, longer ranges need a date.
  if (bucketCount <= 7) {
    return start.toLocaleDateString(undefined, { weekday: "short" });
  }

  return start.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function buildTrend(
  sales: SaleResponse[],
  window: DashboardWindow
): TrendPoint[] {
  const count = trendBucketCount(window);
  const points: TrendPoint[] = Array.from({ length: count }, (_, index) => ({
    label: trendLabel(index, window, count),
    revenue: 0,
    profit: 0,
    orders: 0,
  }));

  for (const sale of sales) {
    const index = trendIndex(new Date(sale.createdAt), window);
    if (index < 0 || index >= count) continue;

    const point = points[index];
    point.revenue += netSaleTotal(sale);
    point.orders += 1;
    if (isCostedSale(sale)) point.profit += saleProfit(sale);
  }

  return points;
}

function emptyPaymentSlices(): Record<PaymentMethod, PaymentSlice> {
  return {
    CASH: { method: "CASH", label: "Cash", value: 0, share: 0 },
    UPI: { method: "UPI", label: "UPI", value: 0, share: 0 },
    CARD: { method: "CARD", label: "Card", value: 0, share: 0 },
  };
}

interface BuildDashboardArgs {
  window: DashboardWindow;
  sales: SaleResponse[];
  previousSales: SaleResponse[];
  returnsReport: ReturnsReportResponse | null;
  previousReturnsReport: ReturnsReportResponse | null;
  products: Product[];
}

export function buildDashboardMetrics({
  window,
  sales,
  previousSales,
  returnsReport,
  previousReturnsReport,
  products,
}: BuildDashboardArgs): DashboardMetrics {
  const activeSales = sales.filter((sale) => !sale.voided);
  const previousActive = previousSales.filter((sale) => !sale.voided);

  const revenue = activeSales.reduce(
    (sum, sale) => sum + netSaleTotal(sale),
    0
  );
  const previousRevenue = previousActive.reduce(
    (sum, sale) => sum + netSaleTotal(sale),
    0
  );
  const orders = activeSales.length;
  const previousOrders = previousActive.length;

  let grossProfit = 0;
  let costedRevenue = 0;
  let taxableRevenue = 0;
  let taxCollected = 0;

  for (const sale of activeSales) {
    taxableRevenue += netSaleTaxable(sale);
    taxCollected += netSaleTax(sale);
    if (!isCostedSale(sale)) continue;
    costedRevenue += netSaleTaxable(sale);
    grossProfit += saleProfit(sale);
  }

  let previousGrossProfit = 0;
  let previousCostedRevenue = 0;
  for (const sale of previousActive) {
    if (!isCostedSale(sale)) continue;
    previousCostedRevenue += netSaleTaxable(sale);
    previousGrossProfit += saleProfit(sale);
  }

  const damagedCost = returnsReport?.summary.damagedCost ?? 0;
  const previousDamagedCost =
    previousReturnsReport?.summary.damagedCost ?? 0;

  // Damaged stock never returns to the shelf, so its cost stays in COGS.
  // Without any cost snapshot the honest answer is "unknown", not a
  // negative profit equal to the damaged cost.
  const profit =
    costedRevenue > 0 ? grossProfit - damagedCost : 0;
  const previousProfit =
    previousCostedRevenue > 0
      ? previousGrossProfit - previousDamagedCost
      : 0;

  const refundTotal = returnsReport?.summary.refundTotal ?? 0;
  const previousRefundTotal =
    previousReturnsReport?.summary.refundTotal ?? 0;

  const payments = emptyPaymentSlices();
  for (const sale of activeSales) {
    const allocation = allocateSalePayments(sale);
    for (const method of PAYMENT_METHODS) {
      payments[method].value += allocation[method];
    }
  }
  const paymentTotal = Object.values(payments).reduce(
    (sum, slice) => sum + slice.value,
    0
  );
  for (const slice of Object.values(payments)) {
    slice.share = paymentTotal > 0 ? (slice.value / paymentTotal) * 100 : 0;
  }

  const hours: HourPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    label: formatHourLabel(hour),
    orders: 0,
    revenue: 0,
  }));

  for (const sale of activeSales) {
    const hour = new Date(sale.createdAt).getHours();
    hours[hour].orders += 1;
    hours[hour].revenue += netSaleTotal(sale);
  }

  const productTotals = new Map<
    number,
    { name: string; units: number; revenue: number }
  >();

  for (const sale of activeSales) {
    for (const item of sale.items) {
      const units = netItemQuantity(item);
      const net = netItemSubtotal(item);
      if (units <= 0 && net <= 0) continue;

      const current = productTotals.get(item.productId) ?? {
        name: item.productName,
        units: 0,
        revenue: 0,
      };

      current.units += units;
      current.revenue += net;
      productTotals.set(item.productId, current);
    }
  }

  const topProducts = [...productTotals.entries()]
    .map(([productId, entry]) => ({ productId, ...entry }))
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
    .slice(0, 6);

  const categoryByProduct = new Map<number, string>();
  for (const product of products) {
    categoryByProduct.set(product.id, product.category?.trim() || "Uncategorised");
  }

  const categoryTotals = new Map<string, CategorySlice>();
  for (const [productId, entry] of productTotals) {
    const name = categoryByProduct.get(productId) ?? "Uncategorised";
    const current = categoryTotals.get(name) ?? {
      name,
      units: 0,
      revenue: 0,
    };
    current.units += entry.units;
    current.revenue += entry.revenue;
    categoryTotals.set(name, current);
  }

  const sortedCategories = [...categoryTotals.values()].sort(
    (a, b) => b.revenue - a.revenue
  );
  const categories =
    sortedCategories.length > 6
      ? [
          ...sortedCategories.slice(0, 5),
          {
            name: "Other",
            units: sortedCategories
              .slice(5)
              .reduce((sum, entry) => sum + entry.units, 0),
            revenue: sortedCategories
              .slice(5)
              .reduce((sum, entry) => sum + entry.revenue, 0),
          },
        ]
      : sortedCategories;

  const reasons = [...(returnsReport?.byReason ?? [])]
    .sort((a, b) => b.refundAmount - a.refundAmount)
    .slice(0, 4)
    .map((entry) => ({
      reason: entry.reason,
      returns: entry.returns,
      refundAmount: entry.refundAmount,
    }));

  const recentSales = [...activeSales].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const costCoveragePct =
    taxableRevenue > 0 ? (costedRevenue / taxableRevenue) * 100 : 0;

  return {
    window,
    revenue,
    previousRevenue,
    revenueDelta: percentChange(revenue, previousRevenue),
    orders,
    previousOrders,
    ordersDelta: percentChange(orders, previousOrders),
    averageBasket: orders > 0 ? revenue / orders : 0,
    taxCollected,
    profit,
    grossProfit,
    profitDelta: percentChange(profit, previousProfit),
    marginPct:
      costedRevenue > 0 ? (profit / costedRevenue) * 100 : null,
    costedRevenue,
    costCoveragePct,
    refundTotal,
    previousRefundTotal,
    refundDelta: percentChange(refundTotal, previousRefundTotal),
    refundedUnits: returnsReport?.summary.refundedUnits ?? 0,
    pendingReturns: returnsReport?.summary.pendingReturns ?? 0,
    returnRatePct: returnsReport?.summary.returnRatePct ?? null,
    damagedCost,
    damagedUnits: returnsReport?.summary.damagedUnits ?? 0,
    trend: buildTrend(activeSales, window),
    hourly: hours,
    payments: Object.values(payments),
    topProducts,
    categories,
    reasons,
    recentSales,
  };
}

export function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCompactCurrency(value: number): string {
  const absolute = Math.abs(value);
  if (absolute >= 10000000) return `₹${(value / 10000000).toFixed(1)}Cr`;
  if (absolute >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (absolute >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-IN");
}

export function formatRangeLabel(
  rangeKey: DashboardRangeKey,
  window: DashboardWindow
): string {
  if (rangeKey === "today") {
    return window.to.toLocaleDateString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }

  const start = startOfDay(window.from);
  const end = startOfDay(window.to);
  const startText = start.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
  const endText = end.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });

  return `${startText} – ${endText}`;
}
