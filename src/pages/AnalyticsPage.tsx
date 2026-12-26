import { useEffect, useMemo, useState } from "react";

import {
  Banknote,
  Boxes,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  CreditCard,
  Download,
  IndianRupee,
  Package,
  RefreshCw,
  RotateCcw,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";

import type {
  PaymentMethod,
  ReturnsReportProductBreakdown,
  ReturnsReportResponse,
  SaleResponse,
} from "../types";

import { getReturnsReport, getSalesBetween } from "../api";
import { downloadCsv, toCsv } from "../utils/csv";
import { costBasis } from "../utils/margin";
import {
  netItemQuantity,
  netItemSubtotal,
  netItemTaxable,
  netSaleTaxable,
  netSaleTotal,
} from "../utils/returns";
import {
  allocateSalePayments,
  PAYMENT_METHODS,
} from "../utils/payments";

import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";

const MONTH_RANGES = [3, 6, 12] as const;

type MonthRange = (typeof MONTH_RANGES)[number];

type ExportKind = "today" | "month" | "custom";

interface ProductSummary {
  id: number;
  name: string;
  units: number;
  // GST-inclusive net line revenue (after returns, before invoice discount).
  revenue: number;
  invoices: number;
  // Margin data, accumulated only from lines that carry both a cost
  // snapshot and the GST split. cost is ITC-aware: GST-exclusive when
  // input tax credit is claimable, otherwise the full GST-inclusive cost.
  // profitRevenue is the ex-GST taxable value. costedUnits tells us how
  // much of the product's volume those figures actually cover.
  cost: number;
  profitRevenue: number;
  costedUnits: number;
  // Month key (YYYY-MM) -> units and GST-inclusive line revenue.
  months: Map<string, { units: number; revenue: number }>;
}

interface CashierSummary {
  name: string;
  revenue: number;
  invoices: number;
  units: number;
  products: ProductSummary[];
}

const paymentMeta: Record<
  PaymentMethod,
  { label: string; icon: typeof Banknote; bar: string; tint: string }
> = {
  CASH: {
    label: "Cash",
    icon: Banknote,
    bar: "bg-emerald-700",
    tint: "bg-emerald-700/10 text-emerald-800",
  },
  UPI: {
    label: "UPI",
    icon: Smartphone,
    bar: "bg-indigo-700",
    tint: "bg-indigo-700/10 text-indigo-800",
  },
  CARD: {
    label: "Card",
    icon: CreditCard,
    bar: "bg-ochre",
    tint: "bg-amber-400/20 text-amber-900",
  },
};

/* ---------- date helpers ---------- */

function startOfDay(offsetDays = 0): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

function startOfMonth(offsetMonths = 0): Date {
  const date = new Date();
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  date.setMonth(date.getMonth() + offsetMonths);
  return date;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: "short",
    year: "2-digit",
  });
}

// <input type="date"> speaks YYYY-MM-DD and must be read back as local
// midnight, not UTC midnight, or the boundary shifts by the offset.
function toDateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return null;

  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );

  return Number.isNaN(date.getTime()) ? null : date;
}

/* ---------- formatting ---------- */

function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactCurrency(value: number): string {
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

function formatReturnRate(rate: number | null): string {
  return rate === null ? "—" : `${rate.toFixed(2)}%`;
}

// Rounds the chart ceiling up to 1/2/5 x 10^n so the axis labels are
// readable numbers instead of the exact peak.
function niceCeiling(value: number): number {
  if (value <= 0) return 1;

  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = value / magnitude;

  if (step <= 1) return magnitude;
  if (step <= 2) return 2 * magnitude;
  if (step <= 5) return 5 * magnitude;

  return 10 * magnitude;
}

/* ---------- aggregation ---------- */

// Voided sales never count, matching the dashboard and the sales report.
function summariseProducts(sales: SaleResponse[]): ProductSummary[] {
  const products = new Map<number, ProductSummary>();
  const invoicesSeen = new Map<number, Set<number>>();

  for (const sale of sales) {
    if (sale.voided) continue;

    const key = monthKey(new Date(sale.createdAt));

    for (const item of sale.items) {
      // Fully returned lines drop out of units, revenue and margin. The
      // backend caches the approved quantities per line.
      const quantity = netItemQuantity(item);

      if (quantity <= 0) continue;

      let entry = products.get(item.productId);

      if (!entry) {
        entry = {
          id: item.productId,
          name: item.productName,
          units: 0,
          revenue: 0,
          invoices: 0,
          cost: 0,
          profitRevenue: 0,
          costedUnits: 0,
          months: new Map(),
        };

        products.set(item.productId, entry);
      }

      // Keep the most recent name, in case the product was renamed.
      entry.name = item.productName;
      entry.units += quantity;
      entry.revenue += netItemSubtotal(item);

      // Margin is only meaningful when the line knows its cost and its
      // post-discount taxable value. Older lines have neither, and are
      // reported as uncovered instead of being guessed at. The cost
      // basis is ITC-aware and applied to the net quantity.
      if (item.costPrice != null && item.taxableAmount != null) {
        const lineCost =
          costBasis(
            item.costPrice,
            quantity,
            item.purchaseTaxRate,
            item.itcEligible
          ) ?? 0;

        entry.costedUnits += quantity;
        entry.profitRevenue += netItemTaxable(item);
        entry.cost += lineCost;
      }

      const month = entry.months.get(key) ?? { units: 0, revenue: 0 };

      month.units += quantity;
      month.revenue += netItemSubtotal(item);
      entry.months.set(key, month);

      const seen = invoicesSeen.get(item.productId) ?? new Set<number>();

      if (!seen.has(sale.id)) {
        seen.add(sale.id);
        entry.invoices += 1;
      }

      invoicesSeen.set(item.productId, seen);
    }
  }

  return [...products.values()].sort((a, b) => b.units - a.units);
}

// A product's margin is only shown when every unit sold in the window has
// a cost snapshot; a partial figure would overstate profit.
function isFullyCosted(product: ProductSummary): boolean {
  return product.units > 0 && product.costedUnits === product.units;
}

// Damaged returns are refunded but never put back on the shelf, so their
// ITC-aware cost stays in COGS. The backend reports that cost per product;
// subtracting it is what turns gross profit into the margin actually kept.
function productProfitWithDamage(
  product: ProductSummary,
  damagedCost: number
): number {
  return product.profitRevenue - product.cost - damagedCost;
}

function productMarginWithDamage(
  product: ProductSummary,
  damagedCost: number
): number | null {
  if (!isFullyCosted(product) || product.profitRevenue <= 0) return null;

  return (productProfitWithDamage(product, damagedCost) / product.profitRevenue) * 100;
}

export default function AnalyticsPage() {
  const [monthRange, setMonthRange] = useState<MonthRange>(6);
  const [sales, setSales] = useState<SaleResponse[]>([]);
  const [returnsReport, setReturnsReport] =
    useState<ReturnsReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [showAllProducts, setShowAllProducts] = useState(false);
  const [openCashier, setOpenCashier] = useState<string | null>(null);

  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [customFrom, setCustomFrom] = useState(() =>
    toDateInputValue(startOfMonth(0))
  );
  const [customTo, setCustomTo] = useState(() =>
    toDateInputValue(new Date())
  );

  const { showToast } = useToast();
  const { user: currentUser } = useAuth();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        // Sales cover two windows so the period-on-period delta works;
        // the returns report only needs the selected window. A missing
        // report must not take the whole analytics page down, so it
        // degrades to null instead of rejecting the pair.
        const salesFrom = startOfMonth(-(monthRange * 2 - 1));
        const reportFrom = startOfMonth(-(monthRange - 1));
        const now = new Date();

        const [data, report] = await Promise.all([
          getSalesBetween(salesFrom, now),
          getReturnsReport(reportFrom, now).catch(() => null),
        ]);

        if (cancelled) return;

        setSales(data);
        setReturnsReport(report);
        setError(null);
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error ? err.message : "Failed to load analytics"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [monthRange, reloadKey]);

  const months = useMemo(
    () =>
      Array.from({ length: monthRange }, (_, index) =>
        startOfMonth(index - (monthRange - 1))
      ),
    [monthRange]
  );

  const { rangeSales, previousSales } = useMemo(() => {
    const start = startOfMonth(-(monthRange - 1)).getTime();
    const current: SaleResponse[] = [];
    const previous: SaleResponse[] = [];

    for (const sale of sales) {
      if (sale.voided) continue;

      const created = new Date(sale.createdAt).getTime();

      if (created >= start) {
        current.push(sale);
      } else {
        previous.push(sale);
      }
    }

    return { rangeSales: current, previousSales: previous };
  }, [sales, monthRange]);

  const products = useMemo(() => summariseProducts(rangeSales), [rangeSales]);

  // Per-product return figures for the selected window, keyed by id so
  // the sales summaries can be annotated without a second pass over the
  // audit rows.
  const returnStats = useMemo(() => {
    const map = new Map<number, ReturnsReportProductBreakdown>();

    for (const entry of returnsReport?.byProduct ?? []) {
      if (entry.productId !== null) map.set(entry.productId, entry);
    }

    return map;
  }, [returnsReport]);

  const damagedCost = returnsReport?.summary.damagedCost ?? 0;

  // Invoice-level margin. A sale is counted only when it has the GST
  // split and every line has a cost snapshot, so the totals never mix
  // measured profit with unknown historical cost.
  const margin = useMemo(() => {
    let netSales = 0;
    let cost = 0;
    let covered = 0;

    for (const sale of rangeSales) {
      if (sale.taxableAmount == null) continue;
      if (sale.items.some((item) => item.costPrice == null)) continue;

      netSales += netSaleTaxable(sale);
      cost += sale.items.reduce((sum, item) => {
        const lineCost =
          costBasis(
            item.costPrice,
            netItemQuantity(item),
            item.purchaseTaxRate,
            item.itcEligible
          ) ?? 0;

        return sum + lineCost;
      }, 0);
      covered += 1;
    }

    // Damaged returns never come back into stock, so their ITC-aware
    // cost stays in COGS. Subtracting it here is what makes the headline
    // margin honest.
    const profit = netSales - cost - damagedCost;

    return {
      netSales,
      cost,
      damagedCost,
      profit,
      marginPct: netSales > 0 ? (profit / netSales) * 100 : null,
      covered,
      invoices: rangeSales.length,
    };
  }, [rangeSales, damagedCost]);

  // One bucket per signed-in account that rang up a sale. Sales from
  // before attribution existed fall into "Unattributed" rather than
  // being silently dropped or credited to someone.
  const cashiers = useMemo<CashierSummary[]>(() => {
    const byCashier = new Map<string, SaleResponse[]>();

    for (const sale of rangeSales) {
      const name = sale.soldBy?.trim() || "Unattributed";
      const list = byCashier.get(name) ?? [];

      list.push(sale);
      byCashier.set(name, list);
    }

    return [...byCashier.entries()]
      .map(([name, list]) => ({
        name,
        revenue: list.reduce((sum, sale) => sum + netSaleTotal(sale), 0),
        invoices: list.length,
        units: list.reduce(
          (sum, sale) =>
            sum +
            sale.items.reduce(
              (quantity, item) => quantity + netItemQuantity(item),
              0
            ),
          0
        ),
        products: summariseProducts(list),
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [rangeSales]);

  const monthBuckets = useMemo(
    () =>
      months.map((month) => {
        const key = monthKey(month);

        let revenue = 0;
        let units = 0;
        let invoices = 0;

        for (const sale of rangeSales) {
          if (monthKey(new Date(sale.createdAt)) !== key) continue;

          revenue += netSaleTotal(sale);
          invoices += 1;

          for (const item of sale.items) {
            units += netItemQuantity(item);
          }
        }

        return { key, label: monthLabel(month), revenue, units, invoices };
      }),
    [months, rangeSales]
  );

  const rangeRevenue = rangeSales.reduce((sum, sale) => sum + netSaleTotal(sale), 0);
  const rangeUnits = products.reduce((sum, entry) => sum + entry.units, 0);
  const previousRevenue = previousSales.reduce(
    (sum, sale) => sum + netSaleTotal(sale),
    0
  );

  const revenueDelta =
    previousRevenue > 0
      ? ((rangeRevenue - previousRevenue) / previousRevenue) * 100
      : null;

  const averageBasket =
    rangeSales.length > 0 ? rangeRevenue / rangeSales.length : 0;

  const peakMonthRevenue = Math.max(
    ...monthBuckets.map((month) => month.revenue),
    0
  );

  const axisMax = niceCeiling(peakMonthRevenue);

  const bestMonth = monthBuckets.reduce(
    (best, current) => (current.revenue > best.revenue ? current : best),
    monthBuckets[0]
  );

  const paymentTotals: Record<PaymentMethod, number> = {
    CASH: 0,
    UPI: 0,
    CARD: 0,
  };

  for (const sale of rangeSales) {
    const allocation = allocateSalePayments(sale);
    for (const method of PAYMENT_METHODS) {
      paymentTotals[method] += allocation[method];
    }
  }

  const paymentMix = (Object.keys(paymentMeta) as PaymentMethod[]).map(
    (method) => {
      const total = paymentTotals[method];

      return {
        method,
        total,
        share: rangeRevenue > 0 ? (total / rangeRevenue) * 100 : 0,
      };
    }
  );

  const peakCashierRevenue = cashiers[0]?.revenue ?? 0;

  const heatmapProducts = showAllProducts ? products : products.slice(0, 8);

  const peakCell = Math.max(
    1,
    ...heatmapProducts.flatMap((product) =>
      months.map((month) => product.months.get(monthKey(month))?.units ?? 0)
    )
  );

  function handleRefresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  function handleRangeChange(range: MonthRange) {
    if (range === monthRange) return;

    setLoading(true);
    setOpenCashier(null);
    setMonthRange(range);
  }

  async function handleExport(kind: ExportKind) {
    let from: Date;
    let to: Date;
    let suffix: string;

    const now = new Date();

    if (kind === "today") {
      from = startOfDay(0);
      to = now;
      suffix = toDateInputValue(now);
    } else if (kind === "month") {
      from = startOfMonth(0);
      to = now;
      suffix = monthKey(now);
    } else {
      const start = parseDateInput(customFrom);
      const end = parseDateInput(customTo);

      if (!start || !end) {
        showToast("Pick both dates first", "error");
        return;
      }

      if (end.getTime() < start.getTime()) {
        showToast("The end date can't be before the start date", "error");
        return;
      }

      from = start;
      to = end;
      to.setHours(23, 59, 59, 999);
      suffix = `${customFrom}_to_${customTo}`;
    }

    setExporting(kind);

    try {
      // Fetched on demand so the file always matches the chosen window,
      // even when it sits outside the months shown in the chart. The
      // returns report is pulled for the same window so the return-rate
      // and damaged-cost columns are not borrowed from another range.
      const [data, exportReport] = await Promise.all([
        getSalesBetween(from, to),
        getReturnsReport(from, to).catch(() => null),
      ]);
      const rows = summariseProducts(data);

      if (rows.length === 0) {
        showToast("No products sold in that range", "info");
        return;
      }

      const exportReturnStats =
        new Map<number, ReturnsReportProductBreakdown>();

      for (const entry of exportReport?.byProduct ?? []) {
        if (entry.productId !== null) {
          exportReturnStats.set(entry.productId, entry);
        }
      }

      const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);

      const csv = toCsv(
        [
          "Product",
          "Units sold",
          "Returned units",
          "Sold units (report)",
          "Return rate (%)",
          "Revenue incl. GST (INR)",
          "Net sales ex-GST (INR)",
          "Invoices",
          "Share of revenue incl. GST (%)",
          "Damaged units",
          "Damaged cost ITC-aware (INR)",
          "COGS ITC-aware (INR)",
          "Gross profit (INR)",
          "Margin (%)",
        ],
        rows.map((row) => {
          const stats = exportReturnStats.get(row.id);
          const rowDamagedCost = stats?.damagedCost ?? 0;
          const fullyCosted = isFullyCosted(row);
          const profit = productProfitWithDamage(row, rowDamagedCost);
          const marginPct = productMarginWithDamage(row, rowDamagedCost);

          return [
            row.name,
            row.units,
            stats?.returnedUnits ?? 0,
            stats?.soldUnits ?? row.units,
            stats?.returnRatePct == null
              ? ""
              : stats.returnRatePct.toFixed(2),
            row.revenue.toFixed(2),
            fullyCosted ? row.profitRevenue.toFixed(2) : "",
            row.invoices,
            totalRevenue > 0
              ? ((row.revenue / totalRevenue) * 100).toFixed(1)
              : "0.0",
            stats?.damagedUnits ?? 0,
            rowDamagedCost.toFixed(2),
            fullyCosted ? row.cost.toFixed(2) : "",
            fullyCosted ? profit.toFixed(2) : "",
            marginPct === null ? "" : marginPct.toFixed(1),
          ];
        })
      );

      downloadCsv(`retailflow-products-${suffix}.csv`, csv);

      showToast(
        `Exported ${rows.length} product${rows.length === 1 ? "" : "s"}`,
        "success"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Export failed",
        "error"
      );
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ChartColumn}
        eyebrow="Administration"
        title="Analytics"
        subtitle="What sold, what it earned, month by month, and a CSV for any window."
        actions={
          <>
            <div className="flex items-center gap-0.5 rounded-full border border-ink/10 bg-paper-light p-0.5">
              {MONTH_RANGES.map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => handleRangeChange(range)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    range === monthRange
                      ? "bg-ink text-white"
                      : "text-ink/55 hover:bg-ink/[0.05] hover:text-ink/80"
                  }`}
                >
                  {range}M
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="rf-button-secondary"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-4 text-sm text-red-700">
          <p>{error}</p>

          <button
            type="button"
            onClick={handleRefresh}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="rf-stat animate-pulse space-y-3">
                <div className="h-3 w-24 rounded bg-ink/10" />
                <div className="h-7 w-32 rounded bg-ink/[0.05]" />
                <div className="h-3 w-20 rounded bg-ink/[0.05]" />
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rf-card h-80 animate-pulse bg-paper lg:col-span-2" />
            <div className="rf-card h-80 animate-pulse bg-paper" />
          </div>
        </>
      ) : (
        !error && (
          <>
            {/* Headline numbers */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Revenue in range (incl. GST)</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700/10 text-indigo-800">
                    <IndianRupee size={16} />
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-2xl font-bold tracking-tight tabular-nums text-ink">
                    {formatCurrency(rangeRevenue)}
                  </p>

                  {revenueDelta !== null && (
                    <span
                      title={`vs ${formatCurrency(previousRevenue)} in the previous ${monthRange} months`}
                      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        revenueDelta >= 0
                          ? "bg-emerald-700/10 text-emerald-800"
                          : "bg-red-600/10 text-red-700"
                      }`}
                    >
                      {revenueDelta >= 0 ? (
                        <TrendingUp size={11} />
                      ) : (
                        <TrendingDown size={11} />
                      )}
                      {revenueDelta >= 0 ? "+" : ""}
                      {revenueDelta.toFixed(0)}%
                    </span>
                  )}
                </div>

                <p className="rf-stat-note">
                  {rangeSales.length} invoice
                  {rangeSales.length === 1 ? "" : "s"} ·{" "}
                  {formatCurrency(averageBasket)} average
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Units sold</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink/[0.05] text-ink/70">
                    <Package size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {rangeUnits.toLocaleString("en-IN")}
                </p>

                <p className="rf-stat-note">
                  {rangeSales.length > 0
                    ? `${(rangeUnits / rangeSales.length).toFixed(
                        1
                      )} items per invoice`
                    : "No sales in this range"}
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Products sold</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700/10 text-emerald-800">
                    <Boxes size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">{products.length}</p>

                <p className="rf-stat-note truncate">
                  {products[0] ? `${products[0].name} leads` : "Nothing sold"}
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Best month</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/20 text-amber-900">
                    <TrendingUp size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {bestMonth.revenue > 0 ? bestMonth.label : "—"}
                </p>

                <p className="rf-stat-note">
                  {bestMonth.revenue > 0
                    ? formatCurrency(bestMonth.revenue)
                    : "No sales in this range"}
                </p>
              </div>
            </div>

            {/* Profit & margin */}
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Profit &amp; margin</h2>

                  <p className="rf-section-subtitle">
                    Ex-GST net sales vs ITC-aware cost · snapshotted at checkout
                  </p>
                </div>

                <span
                  className={
                    margin.marginPct === null
                      ? "rf-badge-neutral"
                      : margin.marginPct >= 0
                        ? "rf-badge-success"
                        : "rf-badge-danger"
                  }
                >
                  {margin.covered === 0
                    ? "No costed sales"
                    : margin.marginPct === null
                      ? "Margin n/a"
                      : `${margin.marginPct.toFixed(1)}% margin`}
                </span>
              </div>

              <div className="grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <p className="rf-stat-label">Net sales (ex-GST)</p>

                  <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-ink">
                    {formatCurrency(margin.netSales)}
                  </p>

                  <p className="rf-stat-note">
                    After discount · GST excluded
                  </p>
                </div>

                <div>
                  <p className="rf-stat-label">Cost of goods sold (ITC-aware)</p>

                  <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-ink">
                    {formatCurrency(margin.cost)}
                  </p>

                  <p className="rf-stat-note">
                    GST-excl. if ITC eligible, else incl. GST
                  </p>
                </div>

                <div>
                  <p className="rf-stat-label">Damaged stock cost (ITC-aware)</p>

                  <p
                    className={`mt-1 text-xl font-bold tracking-tight tabular-nums ${
                      margin.damagedCost > 0
                        ? "text-red-600"
                        : "text-ink"
                    }`}
                  >
                    {formatCurrency(margin.damagedCost)}
                  </p>

                  <p className="rf-stat-note">
                    Refunded but not restocked · stays in COGS
                  </p>
                </div>

                <div>
                  <p className="rf-stat-label">Gross profit</p>

                  <p
                    className={`mt-1 text-xl font-bold tracking-tight tabular-nums ${
                      margin.profit >= 0
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {formatCurrency(margin.profit)}
                  </p>

                  <p className="rf-stat-note">
                    {margin.marginPct === null
                      ? "No ex-GST net sales to measure margin against"
                      : `${margin.marginPct.toFixed(1)}% of ex-GST net sales`}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5">
                <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.05]">
                  <div
                    className={`h-full rounded-full ${
                      margin.profit >= 0
                        ? "bg-emerald-700"
                        : "bg-red-600"
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, margin.marginPct ?? 0)
                      )}%`,
                    }}
                  />
                </div>

                <p className="rf-hint mt-3">
                  {margin.covered === 0
                    ? "No invoice in this range has a cost price yet. Margin appears after the next sale recorded with one."
                    : `Based on ${margin.covered} of ${margin.invoices} invoice${
                        margin.invoices === 1 ? "" : "s"
                      }. Sales recorded before margin tracking are excluded rather than estimated. Cost basis is GST-exclusive where ITC is eligible, otherwise the full GST-inclusive cost.${
                        margin.damagedCost > 0
                          ? ` Damaged returns subtract ${formatCurrency(
                              margin.damagedCost
                            )} of ITC-aware cost that never came back into stock.`
                          : ""
                      }`}
                </p>
              </div>
            </section>

            {/* Returns & damaged stock */}
            <section className="rf-card overflow-hidden">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">
                    Returns &amp; damaged stock
                  </h2>

                  <p className="rf-section-subtitle">
                    Approved returns in this range · return rate is returned
                    units ÷ sold units
                  </p>
                </div>

                <span className="rf-badge-neutral">
                  {returnsReport
                    ? formatReturnRate(returnsReport.summary.returnRatePct)
                    : "No data"}
                </span>
              </div>

              {returnsReport === null ? (
                <EmptyState
                  icon={RotateCcw}
                  title="Returns data unavailable"
                  message="The returns report could not be loaded for this range."
                />
              ) : (
                <>
                  <div className="grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <p className="rf-stat-label">Refunded</p>

                      <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-ink">
                        {formatCurrency(returnsReport.summary.refundTotal)}
                      </p>

                      <p className="rf-stat-note">
                        {returnsReport.summary.approvedReturns} approved return
                        {returnsReport.summary.approvedReturns === 1
                          ? ""
                          : "s"}
                      </p>
                    </div>

                    <div>
                      <p className="rf-stat-label">Returned units</p>

                      <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-ink">
                        {returnsReport.summary.refundedUnits.toLocaleString(
                          "en-IN"
                        )}
                      </p>

                      <p className="rf-stat-note">
                        of{" "}
                        {returnsReport.summary.soldUnits.toLocaleString(
                          "en-IN"
                        )}{" "}
                        sold
                      </p>
                    </div>

                    <div>
                      <p className="rf-stat-label">Damaged units</p>

                      <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-ink">
                        {returnsReport.summary.damagedUnits.toLocaleString(
                          "en-IN"
                        )}
                      </p>

                      <p className="rf-stat-note">
                        Refunded but not restocked
                      </p>
                    </div>

                    <div>
                      <p className="rf-stat-label">Damaged cost (ITC-aware)</p>

                      <p
                        className={`mt-1 text-xl font-bold tracking-tight tabular-nums ${
                          returnsReport.summary.damagedCost > 0
                            ? "text-red-600"
                            : "text-ink"
                        }`}
                      >
                        {formatCurrency(returnsReport.summary.damagedCost)}
                      </p>

                      <p className="rf-stat-note">
                        {returnsReport.summary.damagedCostedUnits <
                        returnsReport.summary.damagedUnits
                          ? `${
                              returnsReport.summary.damagedUnits -
                              returnsReport.summary.damagedCostedUnits
                            } damaged unit(s) have no cost snapshot`
                          : "ITC-aware cost snapshotted at checkout"}
                      </p>
                    </div>
                  </div>

                  {returnsReport.byProduct.length > 0 && (
                    <div className="overflow-x-auto border-t border-ink/[0.07]">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-ink/[0.07] text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                            <th className="px-5 py-2.5">Product</th>
                            <th className="px-3 py-2.5 text-right">
                              Returned
                            </th>
                            <th className="px-3 py-2.5 text-right">Sold</th>
                            <th className="px-3 py-2.5 text-right">
                              Return rate
                            </th>
                            <th className="px-3 py-2.5 text-right">Damaged</th>
                            <th className="px-5 py-2.5 text-right">
                              Damaged cost (ITC-aware)
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {returnsReport.byProduct.slice(0, 10).map((entry) => (
                            <tr
                              key={`${entry.productId ?? "unknown"}-${entry.productName}`}
                              className="border-b border-ink/[0.06] last:border-0"
                            >
                              <td className="max-w-56 truncate px-5 py-2.5 font-medium text-ink/80">
                                {entry.productName}
                              </td>

                              <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                                {entry.returnedUnits}
                              </td>

                              <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                                {entry.soldUnits}
                              </td>

                              <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                                {formatReturnRate(entry.returnRatePct)}
                              </td>

                              <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                                {entry.damagedUnits > 0
                                  ? entry.damagedUnits
                                  : "—"}
                              </td>

                              <td
                                className={`px-5 py-2.5 text-right tabular-nums ${
                                  entry.damagedCost > 0
                                    ? "text-red-600"
                                    : "text-ink/45"
                                }`}
                              >
                                {entry.damagedCost > 0
                                  ? formatCurrency(entry.damagedCost)
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Trend + payment mix */}
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rf-card lg:col-span-2">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Revenue by month (incl. GST)</h2>

                    <p className="rf-section-subtitle">
                      GST inclusive · voided sales excluded
                    </p>
                  </div>

                  <span className="rf-badge-neutral">
                    Last {monthRange} months
                  </span>
                </div>

                <div className="p-5">
                  {rangeRevenue === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm text-ink/55">
                        No revenue recorded in this range.
                      </p>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <div className="flex h-52 w-12 shrink-0 flex-col justify-between pb-6 text-right text-[10px] tabular-nums text-ink/45">
                        {[1, 0.75, 0.5, 0.25, 0].map((factor) => (
                          <span key={factor}>
                            {formatCompactCurrency(axisMax * factor)}
                          </span>
                        ))}
                      </div>

                      <div className="relative h-52 flex-1">
                        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                          {[0, 1, 2, 3, 4].map((line) => (
                            <div
                              key={line}
                              className="border-t border-dashed border-ink/[0.07]"
                            />
                          ))}
                        </div>

                        <div className="relative flex h-full items-end gap-1.5 sm:gap-3">
                          {monthBuckets.map((month) => (
                            <div
                              key={month.key}
                              className="group flex h-full flex-1 flex-col justify-end"
                            >
                              <div className="relative flex flex-1 items-end">
                                {month.revenue > 0 && (
                                  <div
                                    className="w-full rounded-t-md bg-indigo-700 transition-all group-hover:bg-indigo-800"
                                    style={{
                                      height: `${Math.max(
                                        (month.revenue / axisMax) * 100,
                                        2
                                      )}%`,
                                    }}
                                  />
                                )}

                                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[11px] leading-tight text-white shadow-lg group-hover:block">
                                  <p className="font-semibold">
                                    {month.label}
                                  </p>

                                  <p className="text-paper/60">
                                    {formatCurrency(month.revenue)} ·{" "}
                                    {month.invoices} invoice
                                    {month.invoices === 1 ? "" : "s"}
                                  </p>

                                  <p className="text-paper/60">
                                    {month.units} unit
                                    {month.units === 1 ? "" : "s"}
                                  </p>
                                </div>
                              </div>

                              <span className="mt-2 h-4 text-center text-[10px] font-medium text-ink/45">
                                {month.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="rf-card">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Payment mix</h2>

                    <p className="rf-section-subtitle">Share of GST-inclusive revenue</p>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  {rangeRevenue === 0 ? (
                    <p className="py-6 text-center text-sm text-ink/55">
                      No payments recorded yet.
                    </p>
                  ) : (
                    paymentMix.map((entry) => {
                      const meta = paymentMeta[entry.method];
                      const Icon = meta.icon;

                      return (
                        <div key={entry.method}>
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="flex items-center gap-2 text-ink/70">
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-lg ${meta.tint}`}
                              >
                                <Icon size={14} />
                              </span>
                              {meta.label}
                            </span>

                            <span className="tabular-nums text-ink/55">
                              <span className="font-semibold text-ink/90">
                                {formatCurrency(entry.total)}
                              </span>{" "}
                              · {entry.share.toFixed(0)}%
                            </span>
                          </div>

                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.05]">
                            <div
                              className={`h-full rounded-full ${meta.bar}`}
                              style={{ width: `${entry.share}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>

            {/* Cashier performance + ranking */}
            <div className="grid items-start gap-6 lg:grid-cols-3">
              <section className="rf-card overflow-hidden lg:col-span-2">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">
                      GST-inclusive revenue by cashier
                    </h2>

                    <p className="rf-section-subtitle">
                      Click a name to see their best sellers
                    </p>
                  </div>

                  <span className="rf-badge-neutral">
                    {cashiers.length} account
                    {cashiers.length === 1 ? "" : "s"}
                  </span>
                </div>

                {cashiers.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No sales in this range"
                    message="Cashier totals appear once sales are recorded."
                  />
                ) : (
                  <div className="divide-y divide-ink/[0.07]">
                    {cashiers.map((entry) => {
                      const isOpen = openCashier === entry.name;
                      const isSelf = entry.name === currentUser?.username;
                      const isUnattributed = entry.name === "Unattributed";
                      const share =
                        rangeRevenue > 0
                          ? (entry.revenue / rangeRevenue) * 100
                          : 0;

                      return (
                        <div key={entry.name}>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenCashier(isOpen ? null : entry.name)
                            }
                            aria-expanded={isOpen}
                            className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-paper/60"
                          >
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                                isUnattributed
                                  ? "bg-ink/[0.05] text-ink/55"
                                  : "bg-indigo-700/10 text-indigo-700"
                              }`}
                            >
                              {isUnattributed
                                ? "—"
                                : entry.name.charAt(0).toUpperCase()}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="flex items-center gap-2 truncate text-sm font-semibold text-ink/90">
                                {entry.name}

                                {isSelf && (
                                  <span className="rf-badge-info">You</span>
                                )}
                              </p>

                              <p className="mt-0.5 text-xs text-ink/45">
                                {entry.invoices} invoice
                                {entry.invoices === 1 ? "" : "s"} ·{" "}
                                {entry.units} unit
                                {entry.units === 1 ? "" : "s"} ·{" "}
                                {share.toFixed(0)}% of GST-inclusive revenue
                              </p>
                            </div>

                            <div className="hidden w-28 sm:block">
                              <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.05]">
                                <div
                                  className="h-full rounded-full bg-indigo-700"
                                  style={{
                                    width: `${
                                      peakCashierRevenue > 0
                                        ? Math.round(
                                            (entry.revenue /
                                              peakCashierRevenue) *
                                              100
                                          )
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                            </div>

                            <span className="w-24 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                              {formatCurrency(entry.revenue)}
                            </span>

                            <ChevronDown
                              size={16}
                              className={`shrink-0 text-ink/45 transition ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {isOpen && (
                            <div className="border-t border-ink/[0.07] bg-paper/60 px-5 py-4">
                              <div className="mb-3 flex items-center justify-between gap-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/45">
                                  Most sold products
                                </p>

                                <p className="text-[11px] text-ink/45">
                                  {entry.products.length} product
                                  {entry.products.length === 1 ? "" : "s"}
                                </p>
                              </div>

                              <div className="space-y-3">
                                {entry.products.slice(0, 8).map((product) => (
                                  <div key={product.id}>
                                    <div className="flex items-baseline justify-between gap-3 text-sm">
                                      <span className="truncate font-medium text-ink/80">
                                        {product.name}
                                      </span>

                                      <span className="shrink-0 text-xs tabular-nums text-ink/55">
                                        {product.units} sold ·{" "}
                                        {formatCurrency(product.revenue)}
                                      </span>
                                    </div>

                                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-light">
                                      <div
                                        className="h-full rounded-full bg-indigo-400"
                                        style={{
                                          width: `${Math.round(
                                            (product.units /
                                              entry.products[0].units) *
                                              100
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {entry.products.length > 8 && (
                                <p className="mt-3 text-xs text-ink/45">
                                  +{entry.products.length - 8} more product
                                  {entry.products.length - 8 === 1
                                    ? ""
                                    : "s"}
                                </p>
                              )}

                              {isUnattributed && (
                                <p className="mt-3 text-xs text-ink/45">
                                  Sales with no recorded cashier, kept so
                                  the totals still add up.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rf-card">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Top products</h2>

                    <p className="rf-section-subtitle">
                      By units sold · ITC-aware profit where costed
                    </p>
                  </div>
                </div>

                <div className="p-5">
                  {products.length === 0 ? (
                    <p className="py-6 text-center text-sm text-ink/55">
                      Nothing sold in this range.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {products.slice(0, 6).map((product, index) => {
                        const stats = returnStats.get(product.id);
                        const rowDamagedCost = stats?.damagedCost ?? 0;
                        const profit = productProfitWithDamage(
                          product,
                          rowDamagedCost
                        );
                        const marginPct = productMarginWithDamage(
                          product,
                          rowDamagedCost
                        );

                        return (
                          <div key={product.id}>
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                                    index === 0
                                      ? "bg-indigo-700 text-white"
                                      : "bg-ink/[0.05] text-ink/55"
                                  }`}
                                >
                                  {index + 1}
                                </span>

                                <span className="truncate font-medium text-ink/80">
                                  {product.name}
                                </span>
                              </span>

                              <span className="shrink-0 text-xs tabular-nums text-ink/55">
                                {product.units} sold
                                {marginPct !== null && (
                                  <span
                                    title={`${marginPct.toFixed(
                                      1
                                    )}% margin on ${formatCurrency(
                                      product.profitRevenue
                                    )} ex-GST net sales`}
                                    className={`ml-1.5 ${
                                      profit >= 0
                                        ? "text-emerald-600"
                                        : "text-red-500"
                                    }`}
                                  >
                                    · {formatCurrency(profit)}
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="mt-1.5 ml-7 h-1.5 overflow-hidden rounded-full bg-ink/[0.05]">
                              <div
                                className="h-full rounded-full bg-indigo-700"
                                style={{
                                  width: `${Math.round(
                                    (product.units / products[0].units) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Product × month heatmap */}
            <section className="rf-card overflow-hidden">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Which product sold when</h2>

                  <p className="rf-section-subtitle">
                    Units sold per product, per month
                  </p>
                </div>

                {products.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllProducts((value) => !value)}
                    className="text-xs font-semibold text-indigo-700 transition hover:text-indigo-800"
                  >
                    {showAllProducts
                      ? "Show top 8"
                      : `Show all ${products.length}`}
                  </button>
                )}
              </div>

              {products.length === 0 ? (
                <EmptyState
                  icon={ChartColumn}
                  title="Nothing sold in this range"
                  message="Once sales are recorded, the monthly breakdown appears here."
                />
              ) : (
                <>
                  <div className="max-h-[460px] overflow-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr>
                          <th className="sticky left-0 top-0 z-20 w-56 border-b border-ink/10 bg-paper-light px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                            Product
                          </th>

                          {monthBuckets.map((month) => (
                            <th
                              key={month.key}
                              className="sticky top-0 z-10 border-b border-ink/10 bg-paper-light px-1.5 py-2.5 text-center text-[10px] font-semibold text-ink/45"
                            >
                              {month.label}
                            </th>
                          ))}

                          <th className="sticky top-0 z-10 border-b border-ink/10 bg-paper-light px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                            Total
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {heatmapProducts.map((product) => (
                          <tr key={product.id} className="group">
                            <td className="sticky left-0 z-10 max-w-56 border-b border-ink/[0.07] bg-paper-light px-4 py-2 text-sm font-medium text-ink/80 transition group-hover:bg-paper">
                              <span className="block truncate">
                                {product.name}
                              </span>
                            </td>

                            {monthBuckets.map((month) => {
                              const stats = product.months.get(month.key);
                              const units = stats?.units ?? 0;
                              const alpha =
                                0.12 + (units > 0 ? units / peakCell : 0) * 0.78;

                              return (
                                <td
                                  key={month.key}
                                  className="border-b border-ink/[0.07] px-1 py-1.5"
                                >
                                  <div
                                    title={
                                      units > 0
                                        ? `${product.name} · ${month.label}: ${units} sold · ${formatCurrency(
                                            stats?.revenue ?? 0
                                          )}`
                                        : `${product.name} · ${month.label}: no sales`
                                    }
                                    style={
                                      units > 0
                                        ? {
                                            backgroundColor: `rgba(67, 56, 202, ${alpha.toFixed(
                                              2
                                            )})`,
                                            color:
                                              alpha > 0.45
                                                ? "#ffffff"
                                                : "#3730a3",
                                          }
                                        : undefined
                                    }
                                    className={`flex h-9 min-w-11 items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition ${
                                      units > 0
                                        ? "hover:ring-2 hover:ring-indigo-700/25"
                                        : "text-ink/30 group-hover:bg-paper"
                                    }`}
                                  >
                                    {units > 0 ? units : "·"}
                                  </div>
                                </td>
                              );
                            })}

                            <td className="border-b border-ink/[0.07] px-3 py-2 text-right text-sm font-semibold tabular-nums text-ink/90">
                              {product.units}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-ink/[0.07] px-4 py-2.5 text-[11px] text-ink/45">
                    <span>Fewer</span>

                    {[0.12, 0.3, 0.55, 0.9].map((alpha) => (
                      <span
                        key={alpha}
                        className="h-3 w-3 rounded-sm"
                        style={{
                          backgroundColor: `rgba(67, 56, 202, ${alpha})`,
                        }}
                      />
                    ))}

                    <span>More units</span>
                  </div>
                </>
              )}
            </section>

            {/* CSV export */}
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Export CSV</h2>

                  <p className="rf-section-subtitle">
                    Products sold, one row each
                  </p>
                </div>

                <Download size={18} className="text-ink/45" />
              </div>

              <div className="p-5">
                <div className="grid gap-4 lg:grid-cols-[auto_auto_1fr] lg:items-end">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                    <button
                      type="button"
                      onClick={() => handleExport("today")}
                      disabled={exporting !== null}
                      className="rf-button-secondary justify-center"
                    >
                      {exporting === "today" ? "Preparing…" : "Today"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport("month")}
                      disabled={exporting !== null}
                      className="rf-button-secondary justify-center"
                    >
                      {exporting === "month" ? "Preparing…" : "This month"}
                    </button>
                  </div>

                  <div className="hidden h-full border-l border-ink/[0.07] lg:block" />

                  <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <div>
                      <label
                        htmlFor="export-from"
                        className="flex items-center gap-1.5 text-[11px] font-medium text-ink/55"
                      >
                        <CalendarDays size={12} className="text-ink/45" />
                        From
                      </label>

                      <input
                        id="export-from"
                        type="date"
                        value={customFrom}
                        max={customTo}
                        onChange={(event) => setCustomFrom(event.target.value)}
                        className="rf-input"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="export-to"
                        className="text-[11px] font-medium text-ink/55"
                      >
                        To
                      </label>

                      <input
                        id="export-to"
                        type="date"
                        value={customTo}
                        min={customFrom}
                        onChange={(event) => setCustomTo(event.target.value)}
                        className="rf-input"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleExport("custom")}
                      disabled={exporting !== null}
                      className="rf-button-primary justify-center sm:h-10"
                    >
                      {exporting === "custom"
                        ? "Preparing…"
                        : "Export range"}
                    </button>
                  </div>
                </div>

                <p className="rf-hint mt-4">
                  Revenue is the GST-inclusive line total before any
                  invoice-level discount. Net sales is ex-GST after discount.
                  Voided sales are excluded. COGS and damaged cost are
                  ITC-aware: GST-exclusive purchase cost when ITC is eligible,
                  otherwise the full GST-inclusive cost. Profit and margin
                  columns use the cost snapshotted at checkout; products sold
                  before margin tracking are left blank rather than estimated.
                  Return-rate and damaged-cost columns come from approved
                  returns in the same window, and damaged cost is already
                  subtracted from gross profit.
                </p>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
