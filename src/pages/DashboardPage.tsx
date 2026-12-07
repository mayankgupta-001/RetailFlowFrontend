import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import {
  ArrowRight,
  Banknote,
  Boxes,
  CreditCard,
  IndianRupee,
  LayoutDashboard,
  Percent,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Smartphone,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";

import type {
  Discount,
  PaymentMethod,
  Product,
  ReturnsReportResponse,
  StoreSettings,
} from "../types";

import {
  getReturnsReport,
  getSalesBetween,
  getStoreSettings,
  listDiscounts,
} from "../api";

import { netSaleTotal } from "../utils/returns";

import {
  buildDashboardMetrics,
  dashboardRanges,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  formatRangeLabel,
  getDashboardWindow,
  type DashboardMetrics,
  type DashboardRangeKey,
} from "../utils/dashboard";

import { BarChart, DonutChart, TrendChart } from "../components/charts";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";

interface DashboardPageProps {
  products: Product[];
}

const paymentMeta: Record<
  PaymentMethod,
  { label: string; color: string; icon: typeof Banknote; tint: string }
> = {
  CASH: {
    label: "Cash",
    color: "#10b981",
    icon: Banknote,
    tint: "bg-emerald-50 text-emerald-600",
  },
  UPI: {
    label: "UPI",
    color: "#6366f1",
    icon: Smartphone,
    tint: "bg-indigo-50 text-indigo-600",
  },
  CARD: {
    label: "Card",
    color: "#f59e0b",
    icon: CreditCard,
    tint: "bg-amber-50 text-amber-600",
  },
};

const categoryColors = [
  "#4f46e5",
  "#10b981",
  "#f59e0b",
  "#0ea5e9",
  "#f43f5e",
  "#8b5cf6",
];

interface MetricCardProps {
  label: string;
  value: string;
  icon: typeof IndianRupee;
  tint: string;
  note: ReactNode;
  badge?: ReactNode;
  to?: string;
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tint,
  note,
  badge,
  to,
}: MetricCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="rf-stat-label">{label}</p>

        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${tint}`}
        >
          <Icon size={16} />
        </div>
      </div>

      <p className="rf-stat-value">{value}</p>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        {badge}
        <p className="rf-stat-note">{note}</p>
      </div>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="rf-stat group transition hover:border-indigo-300 hover:shadow-sm"
      >
        {body}
      </Link>
    );
  }

  return <div className="rf-stat">{body}</div>;
}

function DeltaBadge({
  value,
  invert = false,
}: {
  value: number | null;
  invert?: boolean;
}) {
  if (value === null) {
    return <span className="rf-badge-neutral">No prior data</span>;
  }

  const positive = invert ? value <= 0 : value >= 0;

  return (
    <span className={positive ? "rf-badge-success" : "rf-badge-danger"}>
      {value >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {value >= 0 ? "+" : ""}
      {value.toFixed(1)}%
    </span>
  );
}

export default function DashboardPage({ products }: DashboardPageProps) {
  const [range, setRange] = useState<DashboardRangeKey>("7d");
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [store, setStore] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        const dashboardWindow = getDashboardWindow(range);

        // The previous period is fetched in parallel with the current
        // one so the comparison badges never arrive later than the KPIs.
        const [
          currentSales,
          previousSales,
          report,
          previousReport,
          discountData,
          storeData,
        ] = await Promise.all([
          getSalesBetween(dashboardWindow.from, dashboardWindow.to),
          getSalesBetween(
            dashboardWindow.previousFrom,
            dashboardWindow.previousTo
          ),
          // Returns reporting is optional: the rest of the dashboard
          // still works if that endpoint is unavailable.
          getReturnsReport(dashboardWindow.from, dashboardWindow.to).catch(
            () => null as ReturnsReportResponse | null
          ),
          getReturnsReport(
            dashboardWindow.previousFrom,
            dashboardWindow.previousTo
          ).catch(() => null as ReturnsReportResponse | null),
          listDiscounts().catch(() => [] as Discount[]),
          getStoreSettings().catch(() => null),
        ]);

        if (cancelled) return;

        setMetrics(
          buildDashboardMetrics({
            window: dashboardWindow,
            sales: currentSales,
            previousSales,
            returnsReport: report,
            previousReturnsReport: previousReport,
            products,
          })
        );
        setDiscounts(discountData);
        setStore(storeData);
        setError(null);
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error ? err.message : "Failed to load dashboard"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [range, reloadKey, products]);

  function handleRefresh() {
    setReloadKey((key) => key + 1);
  }

  const dashboardWindow = getDashboardWindow(range);
  const rangeLabel = formatRangeLabel(range, dashboardWindow);
  const dashboard =
    metrics && metrics.window.rangeKey === range ? metrics : null;

  const now = new Date();

  const lowStock = products
    .filter((product) => product.stock <= product.minStock)
    .sort((a, b) => a.stock - b.stock);
  const outOfStock = products.filter((product) => product.stock === 0).length;

  const activePromotions = discounts.filter(
    (discount) =>
      discount.active &&
      new Date(discount.startAt) <= now &&
      new Date(discount.endAt) >= now
  );

  const categoryDonut =
    dashboard?.categories.map((category, index) => ({
      label: category.name,
      value: category.revenue,
      color: categoryColors[index % categoryColors.length],
    })) ?? [];
  const categoryRevenue =
    dashboard?.categories.reduce((sum, category) => sum + category.revenue, 0) ??
    0;

  const paymentDonut =
    dashboard?.payments.map((payment) => ({
      label: paymentMeta[payment.method].label,
      value: payment.value,
      color: paymentMeta[payment.method].color,
    })) ?? [];

  const topUnits = dashboard?.topProducts[0]?.units ?? 1;
  const maxReason = dashboard?.reasons[0]?.refundAmount ?? 1;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        eyebrow="Administration"
        title="Dashboard"
        subtitle={`${store?.shopName ?? "Your store"} · ${rangeLabel}`}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
              {dashboardRanges.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setRange(option.key)}
                  aria-pressed={range === option.key}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    range === option.key
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {option.shortLabel}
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

            <Link to="/checkout" className="rf-button-primary">
              <Plus size={16} />
              New sale
            </Link>
          </>
        }
      />

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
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

      {!dashboard ? (
        error ? null : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="rf-stat animate-pulse space-y-3">
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="h-7 w-32 rounded bg-slate-100" />
                <div className="h-3 w-20 rounded bg-slate-100" />
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rf-card h-80 animate-pulse bg-slate-50 lg:col-span-2" />
            <div className="rf-card h-80 animate-pulse bg-slate-50" />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rf-card h-64 animate-pulse bg-slate-50 lg:col-span-2" />
            <div className="rf-card h-64 animate-pulse bg-slate-50" />
          </div>
        </div>
        )
      ) : (
        <div
          className={`space-y-6 transition-opacity ${
            loading ? "opacity-60" : "opacity-100"
          }`}
        >
          {/* Headline numbers */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Net revenue"
              value={formatCurrency(dashboard.revenue)}
              icon={IndianRupee}
              tint="bg-indigo-50 text-indigo-600"
              badge={<DeltaBadge value={dashboard.revenueDelta} />}
              note={`incl. ${formatCurrency(dashboard.taxCollected)} GST`}
              to="/reports"
            />

            <MetricCard
              label="Net profit"
              value={formatCurrency(dashboard.profit)}
              icon={TrendingUp}
              tint="bg-emerald-50 text-emerald-600"
              badge={<DeltaBadge value={dashboard.profitDelta} />}
              note={
                dashboard.marginPct === null
                  ? "Cost snapshots unavailable"
                  : `${dashboard.marginPct.toFixed(
                      1
                    )}% margin · ${dashboard.costCoveragePct.toFixed(
                      0
                    )}% costed`
              }
              to="/analytics"
            />

            <MetricCard
              label="Orders"
              value={formatNumber(dashboard.orders)}
              icon={Receipt}
              tint="bg-slate-100 text-slate-600"
              badge={<DeltaBadge value={dashboard.ordersDelta} />}
              note={`${formatCurrency(
                dashboard.averageBasket
              )} average basket`}
              to="/invoices"
            />

            <MetricCard
              label="Refunds"
              value={formatCurrency(dashboard.refundTotal)}
              icon={RotateCcw}
              tint="bg-rose-50 text-rose-600"
              badge={<DeltaBadge value={dashboard.refundDelta} invert />}
              note={
                dashboard.pendingReturns > 0
                  ? `${dashboard.pendingReturns} pending approval`
                  : `${dashboard.refundedUnits} units refunded`
              }
              to="/returns-report"
            />
          </div>

          {/* Trend + payment mix */}
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rf-card lg:col-span-2">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Revenue &amp; profit</h2>
                  <p className="rf-section-subtitle">
                    {dashboard.window.bucket === "hour"
                      ? "Hourly totals"
                      : dashboard.window.bucket === "week"
                        ? "Weekly totals"
                        : "Daily totals"}{" "}
                    · {dashboard.window.compareLabel}
                  </p>
                </div>

                <DeltaBadge value={dashboard.revenueDelta} />
              </div>

              <div className="p-5 pt-4">
                <TrendChart
                  data={dashboard.trend}
                  height={250}
                  formatValue={formatCurrency}
                  formatAxis={formatCompactCurrency}
                />
              </div>
            </section>

            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Payment mix</h2>
                  <p className="rf-section-subtitle">
                    Tender split for the selected range
                  </p>
                </div>
              </div>

              <div className="p-5">
                {dashboard.orders === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No payments recorded in this range.
                  </p>
                ) : (
                  <DonutChart
                    data={paymentDonut}
                    centerLabel="collected"
                    centerValue={formatCompactCurrency(dashboard.revenue)}
                  />
                )}
              </div>
            </section>
          </div>

          {/* Top products + busiest hours */}
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Top products</h2>
                  <p className="rf-section-subtitle">By net units sold</p>
                </div>

                <Link
                  to="/analytics"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                >
                  Analytics
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="p-5">
                {dashboard.topProducts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    Nothing sold in this range.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {dashboard.topProducts.map((product) => (
                      <div key={product.productId}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate font-medium text-slate-700">
                            {product.name}
                          </span>

                          <span className="shrink-0 text-xs tabular-nums text-slate-500">
                            {formatNumber(product.units)} sold
                          </span>
                        </div>

                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-500"
                            style={{
                              width: `${Math.round(
                                (product.units / topUnits) * 100
                              )}%`,
                            }}
                          />
                        </div>

                        <p className="mt-1 text-[11px] tabular-nums text-slate-400">
                          {formatCurrency(product.revenue)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="rf-card lg:col-span-2">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Busiest hours</h2>
                  <p className="rf-section-subtitle">
                    Orders by time of day across the range
                  </p>
                </div>

                <span className="rf-badge-info">
                  {formatNumber(dashboard.orders)} orders
                </span>
              </div>

              <div className="p-5 pt-4">
                <BarChart
                  data={dashboard.hourly.map((hour) => ({
                    label: hour.label,
                    value: hour.orders,
                  }))}
                  height={200}
                  formatValue={(value) =>
                    `${Math.round(value)} ${
                      Math.round(value) === 1 ? "order" : "orders"
                    }`
                  }
                  formatAxis={(value) => String(Math.round(value))}
                />
              </div>
            </section>
          </div>

          {/* Returns + recent sales */}
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Returns &amp; damaged</h2>
                  <p className="rf-section-subtitle">
                    {formatNumber(dashboard.refundedUnits)} units refunded
                  </p>
                </div>

                <Link
                  to="/returns-report"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                >
                  Report
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="space-y-5 p-5">
                <div>
                  <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                    {formatCurrency(dashboard.refundTotal)}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    refunded
                    <DeltaBadge value={dashboard.refundDelta} invert />
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Return rate
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-slate-800">
                      {dashboard.returnRatePct === null
                        ? "—"
                        : `${dashboard.returnRatePct.toFixed(1)}%`}
                    </p>
                  </div>

                  <div className="rounded-xl bg-amber-50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-600/70">
                      Damaged cost
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-amber-700">
                      {formatCurrency(dashboard.damagedCost)}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Top reasons
                  </p>

                  {dashboard.reasons.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No returns recorded in this range.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {dashboard.reasons.map((reason) => (
                        <div key={reason.reason}>
                          <div className="flex items-baseline justify-between gap-3 text-xs">
                            <span className="truncate text-slate-600">
                              {reason.reason}
                            </span>
                            <span className="shrink-0 tabular-nums font-semibold text-slate-700">
                              {formatCurrency(reason.refundAmount)}
                            </span>
                          </div>

                          <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-rose-400"
                              style={{
                                width: `${Math.max(
                                  Math.round(
                                    (reason.refundAmount / maxReason) * 100
                                  ),
                                  4
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {dashboard.pendingReturns > 0 && (
                  <Link
                    to="/returns"
                    className="flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100"
                  >
                    {dashboard.pendingReturns} return
                    {dashboard.pendingReturns === 1 ? "" : "s"} awaiting
                    approval
                    <ArrowRight size={13} />
                  </Link>
                )}
              </div>
            </section>

            <section className="rf-card overflow-hidden lg:col-span-2">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Recent sales</h2>
                  <p className="rf-section-subtitle">
                    {formatNumber(dashboard.orders)} invoice
                    {dashboard.orders === 1 ? "" : "s"} in this range
                  </p>
                </div>

                <Link
                  to="/invoices"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                >
                  View all
                  <ArrowRight size={13} />
                </Link>
              </div>

              {dashboard.recentSales.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="No sales in this range"
                  message="Completed checkouts will show up here as they happen."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {dashboard.recentSales.slice(0, 6).map((sale) => (
                    <div
                      key={sale.id}
                      className="flex items-center justify-between gap-4 px-5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {sale.items
                            .map(
                              (item) => `${item.productName} × ${item.quantity}`
                            )
                            .join(", ")}
                        </p>

                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono">
                            {sale.invoiceNumber}
                          </span>
                          <span>·</span>
                          <span>
                            {new Date(sale.createdAt).toLocaleString(
                              undefined,
                              {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </span>
                          <span>·</span>
                          <span>{paymentMeta[sale.paymentMethod].label}</span>
                          {sale.soldBy && (
                            <>
                              <span>·</span>
                              <span>{sale.soldBy}</span>
                            </>
                          )}
                        </p>
                      </div>

                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                        {formatCurrency(netSaleTotal(sale))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Category mix + inventory + promotions */}
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Category mix</h2>
                  <p className="rf-section-subtitle">Share of product revenue</p>
                </div>
              </div>

              <div className="p-5">
                {categoryDonut.length === 0 || categoryRevenue === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No categorised sales in this range.
                  </p>
                ) : (
                  <DonutChart
                    data={categoryDonut}
                    centerLabel="product sales"
                    centerValue={formatCompactCurrency(categoryRevenue)}
                    size={150}
                  />
                )}
              </div>
            </section>

            <section className="rf-card overflow-hidden">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Inventory alerts</h2>
                  <p className="rf-section-subtitle">
                    At or below the minimum level
                  </p>
                </div>

                <Link
                  to="/inventory"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                >
                  Manage
                  <ArrowRight size={13} />
                </Link>
              </div>

              {lowStock.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="Stock levels look healthy"
                  message="Every product is above its minimum threshold."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  <div className="flex items-center justify-between px-5 py-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600">
                      <TriangleAlert size={13} />
                      {lowStock.length} below minimum
                    </span>
                    <span>{outOfStock} out of stock</span>
                  </div>

                  {lowStock.slice(0, 5).map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-4 px-5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Minimum {product.minStock}
                        </p>
                      </div>

                      <span
                        className={
                          product.stock === 0
                            ? "rf-badge-danger"
                            : "rf-badge-warning"
                        }
                      >
                        {product.stock === 0
                          ? "Out of stock"
                          : `${product.stock} left`}
                      </span>
                    </div>
                  ))}

                  {lowStock.length > 5 && (
                    <p className="px-5 py-3 text-xs text-slate-400">
                      +{lowStock.length - 5} more below minimum
                    </p>
                  )}
                </div>
              )}
            </section>

            <section className="rf-card overflow-hidden">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Active promotions</h2>
                  <p className="rf-section-subtitle">Running right now</p>
                </div>

                <Link
                  to="/discounts"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                >
                  Manage
                  <ArrowRight size={13} />
                </Link>
              </div>

              {activePromotions.length === 0 ? (
                <div className="px-5 py-8 text-center">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    <Percent size={18} />
                  </div>

                  <p className="mt-3 text-sm text-slate-500">
                    No promotions are running.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activePromotions.slice(0, 4).map((promotion) => (
                    <div key={promotion.id} className="px-5 py-3">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {promotion.name}
                      </p>

                      <p className="mt-0.5 text-xs text-slate-400">
                        {promotion.type === "PERCENTAGE"
                          ? `${promotion.value}% off`
                          : `${formatCurrency(promotion.value)} off`}{" "}
                        · until{" "}
                        {new Date(promotion.endAt).toLocaleDateString(
                          undefined,
                          { day: "numeric", month: "short" }
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
