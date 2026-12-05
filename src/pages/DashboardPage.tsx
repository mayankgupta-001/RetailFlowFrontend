import { useEffect, useState } from "react";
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
  Smartphone,
  TriangleAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

import type {
  Discount,
  PaymentMethod,
  Product,
  SaleResponse,
  StoreSettings,
} from "../types";

import {
  getSalesBetween,
  getStoreSettings,
  listDiscounts,
} from "../api";

import {
  netItemQuantity,
  netItemSubtotal,
  netSaleTax,
  netSaleTotal,
} from "../utils/returns";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";

interface DashboardPageProps {
  products: Product[];
}

const paymentMeta: Record<
  PaymentMethod,
  { label: string; icon: typeof Banknote; bar: string; tint: string }
> = {
  CASH: {
    label: "Cash",
    icon: Banknote,
    bar: "bg-emerald-500",
    tint: "bg-emerald-50 text-emerald-600",
  },
  UPI: {
    label: "UPI",
    icon: Smartphone,
    bar: "bg-indigo-500",
    tint: "bg-indigo-50 text-indigo-600",
  },
  CARD: {
    label: "Card",
    icon: CreditCard,
    bar: "bg-amber-500",
    tint: "bg-amber-50 text-amber-600",
  },
};

function startOfDay(offsetDays = 0): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function DashboardPage({ products }: DashboardPageProps) {
  const [sales, setSales] = useState<SaleResponse[]>([]);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [store, setStore] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        // One request covers both the 7-day chart and the week-on-week
        // comparison: the previous week is derived from the same payload.
        const from = startOfDay(-13);
        const to = new Date();

        const [salesData, discountData, storeData] = await Promise.all([
          getSalesBetween(from, to),
          // Neither of these is essential to the numbers above, so a
          // failure degrades that card instead of blanking the page.
          listDiscounts().catch(() => [] as Discount[]),
          getStoreSettings().catch(() => null),
        ]);

        if (cancelled) return;

        setSales(salesData);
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
  }, [reloadKey]);

  function handleRefresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  const now = new Date();
  const todayStart = startOfDay(0);

  // Voided sales never count towards revenue, same rule as the report.
  const activeSales = sales.filter((sale) => !sale.voided);

  const todaySales = activeSales.filter(
    (sale) => new Date(sale.createdAt) >= todayStart
  );

  const todayRevenue = todaySales.reduce((sum, sale) => sum + netSaleTotal(sale), 0);
  const todayTax = todaySales.reduce(
    (sum, sale) => sum + netSaleTax(sale),
    0
  );
  const averageBasket =
    todaySales.length > 0 ? todayRevenue / todaySales.length : 0;

  const weekStart = startOfDay(-6);
  const previousWeekStart = startOfDay(-13);

  const weekRevenue = activeSales
    .filter((sale) => new Date(sale.createdAt) >= weekStart)
    .reduce((sum, sale) => sum + netSaleTotal(sale), 0);

  const previousWeekRevenue = activeSales
    .filter((sale) => {
      const created = new Date(sale.createdAt).getTime();
      return (
        created >= previousWeekStart.getTime() &&
        created < weekStart.getTime()
      );
    })
    .reduce((sum, sale) => sum + netSaleTotal(sale), 0);

  const revenueDelta =
    previousWeekRevenue > 0
      ? ((weekRevenue - previousWeekRevenue) / previousWeekRevenue) * 100
      : null;

  const dayBuckets = Array.from({ length: 7 }, (_, index) => {
    const offset = index - 6;
    const start = startOfDay(offset);
    const end = startOfDay(offset + 1);

    const total = activeSales.reduce((sum, sale) => {
      const created = new Date(sale.createdAt).getTime();
      return created >= start.getTime() && created < end.getTime()
        ? sum + netSaleTotal(sale)
        : sum;
    }, 0);

    return {
      key: start.toISOString(),
      label: start.toLocaleDateString(undefined, { weekday: "short" }),
      total,
      isToday: offset === 0,
    };
  });

  const peakDay = Math.max(...dayBuckets.map((day) => day.total), 1);

  const paymentMix = (Object.keys(paymentMeta) as PaymentMethod[]).map(
    (method) => {
      const total = todaySales
        .filter((sale) => sale.paymentMethod === method)
        .reduce((sum, sale) => sum + netSaleTotal(sale), 0);

      return {
        method,
        total,
        share: todayRevenue > 0 ? (total / todayRevenue) * 100 : 0,
      };
    }
  );

  const productTotals = new Map<string, { quantity: number; revenue: number }>();

  for (const sale of todaySales) {
    for (const item of sale.items) {
      const current = productTotals.get(item.productName) ?? {
        quantity: 0,
        revenue: 0,
      };

      productTotals.set(item.productName, {
        quantity: current.quantity + netItemQuantity(item),
        revenue: current.revenue + netItemSubtotal(item),
      });
    }
  }

  const topProducts = [...productTotals.entries()]
    .sort((a, b) => b[1].quantity - a[1].quantity)
    .slice(0, 5);

  const topQuantity = topProducts[0]?.[1].quantity ?? 0;

  const recentSales = [...todaySales]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, 6);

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

  const todayLabel = now.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        eyebrow="Administration"
        title="Dashboard"
        subtitle={`${store?.shopName ?? "Your store"} · ${todayLabel}`}
        actions={
          <>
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

      {loading ? (
        <>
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
            <div className="rf-card h-64 animate-pulse bg-slate-50 lg:col-span-2" />
            <div className="rf-card h-64 animate-pulse bg-slate-50" />
          </div>
        </>
      ) : (
        !error && (
          <>
            {/* Headline numbers */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Revenue today</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <IndianRupee size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">{formatCurrency(todayRevenue)}</p>

                <p className="rf-stat-note flex flex-wrap items-center gap-1.5">
                  <span>7-day total {formatCurrency(weekRevenue)}</span>

                  {revenueDelta !== null && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-semibold ${
                        revenueDelta >= 0 ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {revenueDelta >= 0 ? (
                        <TrendingUp size={12} />
                      ) : (
                        <TrendingDown size={12} />
                      )}
                      {revenueDelta >= 0 ? "+" : ""}
                      {revenueDelta.toFixed(0)}%
                    </span>
                  )}
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Sales today</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Receipt size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">{todaySales.length}</p>

                <p className="rf-stat-note">
                  {todaySales.length === 0
                    ? "No sales yet today"
                    : `${formatCurrency(averageBasket)} average basket`}
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">GST collected</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <Wallet size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">{formatCurrency(todayTax)}</p>

                <p className="rf-stat-note">Included in today's revenue</p>
              </div>

              <Link
                to="/inventory"
                className="rf-stat group transition hover:border-amber-300"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Low stock</p>

                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      lowStock.length > 0
                        ? "bg-amber-50 text-amber-600"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <TriangleAlert size={16} />
                  </div>
                </div>

                <p
                  className={`rf-stat-value ${
                    lowStock.length > 0 ? "text-amber-600" : ""
                  }`}
                >
                  {lowStock.length}
                </p>

                <p className="rf-stat-note flex items-center gap-1">
                  <span>
                    {outOfStock} out of stock ·{" "}
                    {lowStock.length === 1 ? "item needs" : "items need"} review
                  </span>

                  <ArrowRight
                    size={12}
                    className="opacity-0 transition group-hover:opacity-100"
                  />
                </p>
              </Link>
            </div>

            {/* Trend + payment mix */}
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rf-card lg:col-span-2">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Revenue — last 7 days</h2>

                    <p className="rf-section-subtitle">
                      GST inclusive, voided sales and refunds excluded
                    </p>
                  </div>

                  <span
                    className={
                      revenueDelta === null
                        ? "rf-badge-neutral"
                        : revenueDelta >= 0
                          ? "rf-badge-success"
                          : "rf-badge-danger"
                    }
                  >
                    {revenueDelta === null
                      ? "No prior week"
                      : `${revenueDelta >= 0 ? "+" : ""}${revenueDelta.toFixed(
                          0
                        )}% vs prior 7 days`}
                  </span>
                </div>

                <div className="p-5">
                  <div className="flex h-40 items-end gap-2 sm:gap-3">
                    {dayBuckets.map((day) => (
                      <div
                        key={day.key}
                        className="flex h-full flex-1 flex-col justify-end gap-2"
                      >
                        <div
                          className="flex w-full flex-1 cursor-default items-end"
                          title={`${day.label}: ${formatCurrency(day.total)}`}
                        >
                          <div
                            className={`w-full rounded-t-md transition-all ${
                              day.isToday
                                ? "bg-indigo-600"
                                : "bg-indigo-200 hover:bg-indigo-300"
                            }`}
                            style={{
                              height: `${
                                day.total > 0
                                  ? Math.max((day.total / peakDay) * 100, 4)
                                  : 2
                              }%`,
                            }}
                          />
                        </div>

                        <span
                          className={`text-center text-[11px] font-medium ${
                            day.isToday ? "text-indigo-700" : "text-slate-400"
                          }`}
                        >
                          {day.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="rf-card">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Payment mix</h2>

                    <p className="rf-section-subtitle">Today's tenders</p>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  {todayRevenue === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                      No payments recorded yet.
                    </p>
                  ) : (
                    paymentMix.map((entry) => {
                      const meta = paymentMeta[entry.method];
                      const Icon = meta.icon;

                      return (
                        <div key={entry.method}>
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="flex items-center gap-2 text-slate-600">
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-lg ${meta.tint}`}
                              >
                                <Icon size={14} />
                              </span>
                              {meta.label}
                            </span>

                            <span className="tabular-nums font-semibold text-slate-800">
                              {formatCurrency(entry.total)}
                            </span>
                          </div>

                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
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

            {/* Recent sales + top products */}
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rf-card overflow-hidden lg:col-span-2">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Recent sales</h2>

                    <p className="rf-section-subtitle">
                      {todaySales.length} invoice
                      {todaySales.length === 1 ? "" : "s"} today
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

                {recentSales.length === 0 ? (
                  <EmptyState
                    icon={Receipt}
                    title="No sales yet today"
                    message="Completed checkouts will show up here as they happen."
                  />
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentSales.map((sale) => (
                      <div
                        key={sale.id}
                        className="flex items-center justify-between gap-4 px-5 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {sale.items
                              .map(
                                (item) =>
                                  `${item.productName} × ${item.quantity}`
                              )
                              .join(", ")}
                          </p>

                          <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                            <span className="font-mono">
                              {sale.invoiceNumber}
                            </span>
                            <span>·</span>
                            <span>
                              {new Date(sale.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            <span>·</span>
                            <span>{paymentMeta[sale.paymentMethod].label}</span>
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

              <section className="rf-card">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Top products</h2>

                    <p className="rf-section-subtitle">By units sold today</p>
                  </div>
                </div>

                <div className="p-5">
                  {topProducts.length === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                      Nothing sold yet today.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {topProducts.map(([name, stats]) => (
                        <div key={name}>
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate font-medium text-slate-700">
                              {name}
                            </span>

                            <span className="shrink-0 text-xs tabular-nums text-slate-500">
                              {stats.quantity} sold
                            </span>
                          </div>

                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{
                                width: `${Math.round(
                                  (stats.quantity / topQuantity) * 100
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Inventory + promotions */}
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rf-card overflow-hidden lg:col-span-2">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Inventory alerts</h2>

                    <p className="rf-section-subtitle">
                      At or below the minimum stock level
                    </p>
                  </div>

                  <Link
                    to="/inventory"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                  >
                    Manage stock
                    <ArrowRight size={13} />
                  </Link>
                </div>

                {lowStock.length === 0 ? (
                  <EmptyState
                    icon={Boxes}
                    title="Stock levels look healthy"
                    message="Every product is above its minimum stock threshold."
                  />
                ) : (
                  <div className="divide-y divide-slate-100">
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
                        +{lowStock.length - 5} more product
                        {lowStock.length - 5 === 1 ? "" : "s"} below minimum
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
          </>
        )
      )}
    </div>
  );
}
