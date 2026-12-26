import { useEffect, useState } from "react";
import { BarChart3, Download, Receipt, Search } from "lucide-react";
import type { SaleResponse, SaleReturnResponse } from "../types";
import { getSalesBetween, voidSale } from "../api";
import { useToast } from "../contexts/ToastContext";
import ConfirmDialog from "../components/ConfirmDialog";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import ReturnModal from "../components/ReturnModal";
import {
  paymentBreakdownCsv,
  paymentBreakdownLabel,
} from "../utils/payments";
import {
  hasReturnableItems,
  netItemQuantity,
  netSaleCgst,
  netSaleSgst,
  netSaleTax,
  netSaleTaxable,
  netSaleTotal,
} from "../utils/returns";

type RangePreset = "today" | "month" | "custom";

const presets: { value: RangePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom" },
];

function getPresetRange(preset: "today" | "month"): { from: Date; to: Date } {
  const now = new Date();
  if (preset === "today") {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    to.setMilliseconds(-1);
    return { from, to };
  }
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  to.setMilliseconds(-1);
  return { from, to };
}

function toDateInputValue(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface SalesReportPageProps {
  /** Voiding a sale restores stock, so the shared product list must refresh. */
  onStockChanged?: () => void;
}

export default function SalesReportPage({
  onStockChanged,
}: SalesReportPageProps) {
  const [preset, setPreset] = useState<RangePreset>("today");
  const [customFrom, setCustomFrom] = useState(toDateInputValue(new Date()));
  const [customTo, setCustomTo] = useState(toDateInputValue(new Date()));
  const [sales, setSales] = useState<SaleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invoiceQuery, setInvoiceQuery] = useState("");
  const [voidTargetId, setVoidTargetId] = useState<number | null>(null);
  const [returnTarget, setReturnTarget] = useState<SaleResponse | null>(null);
  const { showToast } = useToast();

  function getActiveRange(): { from: Date; to: Date } {
    if (preset === "custom") {
      const from = new Date(customFrom + "T00:00:00");
      const to = new Date(customTo + "T23:59:59");
      return { from, to };
    }
    return getPresetRange(preset);
  }

  async function loadSales() {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getActiveRange();
      const data = await getSalesBetween(from, to);
      setSales(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customFrom, customTo]);

  const activeSales = sales.filter((s) => !s.voided);

  const totalRevenue = activeSales.reduce((sum, s) => sum + netSaleTotal(s), 0);
  const saleCount = activeSales.length;

  // Headline revenue stays gross (tax-inclusive) so the number matches
  // what was actually collected, net of refunds; tax is shown alongside,
  // never split out.
  const totalTax = activeSales.reduce((sum, s) => sum + netSaleTax(s), 0);
  const totalTaxable = activeSales.reduce(
    (sum, s) => sum + netSaleTaxable(s),
    0
  );

  const productTotals = new Map<string, number>();
  for (const sale of activeSales) {
    for (const item of sale.items) {
      productTotals.set(
        item.productName,
        (productTotals.get(item.productName) ?? 0) + netItemQuantity(item)
      );
    }
  }
  const topProducts = [...productTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const topQuantity = topProducts[0]?.[1] ?? 0;

  function handleExportCsv() {
    const rows = [
      [
        "Invoice",
        "Date",
        "Items",
        "Subtotal",
        "Discount",
        "Taxable Value",
        "CGST",
        "SGST",
        "Tax",
        "Total",
        "Refunded",
        "Payment Breakdown",
        "Voided",
      ],
      ...sales.map((s) => [
        s.invoiceNumber,
        new Date(s.createdAt).toLocaleString(),
        s.items.map((i) => `${i.productName} x${i.quantity}`).join("; "),
        s.subtotal.toFixed(2),
        s.discount.toFixed(2),
        s.taxableAmount != null ? netSaleTaxable(s).toFixed(2) : "",
        s.cgstAmount != null ? netSaleCgst(s).toFixed(2) : "",
        s.sgstAmount != null ? netSaleSgst(s).toFixed(2) : "",
        s.taxAmount != null ? netSaleTax(s).toFixed(2) : "",
        netSaleTotal(s).toFixed(2),
        (s.returnedTotal ?? 0).toFixed(2),
        paymentBreakdownCsv(s),
        s.voided ? "Yes" : "No",
      ]),
    ];
    const csvContent = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `retailflow-sales-${toDateInputValue(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleVoidConfirmed() {
    if (voidTargetId === null) return;
    try {
      await voidSale(voidTargetId);
      showToast("Sale voided and stock restored", "success");
      onStockChanged?.();
      await loadSales();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to void sale", "error");
    } finally {
      setVoidTargetId(null);
    }
  }

  function handleReturnCreated(saleReturn: SaleReturnResponse) {
    showToast(
      saleReturn.status === "APPROVED"
        ? `Return ${saleReturn.returnNumber} approved`
        : `Return ${saleReturn.returnNumber} sent for approval`,
      "success"
    );

    if (saleReturn.status === "APPROVED") {
      onStockChanged?.();
    }

    void loadSales();
  }

  const filteredForSearch = sales.filter((s) =>
    s.invoiceNumber.toLowerCase().includes(invoiceQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={BarChart3}
        eyebrow="Reports"
        title="Sales report"
        subtitle="Revenue, tax collected and individual invoices for the selected period."
        actions={
          <>
            <div className="inline-flex rounded-xl border border-ink/10 bg-paper-light p-1">
              {presets.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPreset(option.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    preset === option.value
                      ? "bg-ink text-white"
                      : "text-ink/55 hover:bg-paper"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={sales.length === 0}
              className="rf-button-secondary"
            >
              <Download size={16} />
              Export CSV
            </button>
          </>
        }
      />

      {preset === "custom" && (
        <div className="rf-card flex flex-wrap items-end gap-4 p-4">
          <div>
            <label className="rf-label">From</label>

            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rf-input w-auto"
            />
          </div>

          <div>
            <label className="rf-label">To</label>

            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rf-input w-auto"
            />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="rf-stat animate-pulse space-y-3">
              <div className="h-3 w-20 rounded bg-ink/10" />
              <div className="h-7 w-28 rounded bg-ink/[0.05]" />
            </div>
          ))}
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rf-stat">
              <p className="rf-stat-label">Total revenue</p>

              <p className="rf-stat-value">₹{totalRevenue.toFixed(2)}</p>

              <p className="rf-stat-note">GST inclusive</p>
            </div>

            <div className="rf-stat">
              <p className="rf-stat-label">GST collected</p>

              <p className="rf-stat-value">₹{totalTax.toFixed(2)}</p>

              <p className="rf-stat-note">
                on ₹{totalTaxable.toFixed(2)} taxable
              </p>
            </div>

            <div className="rf-stat">
              <p className="rf-stat-label">Taxable value</p>

              <p className="rf-stat-value">₹{totalTaxable.toFixed(2)}</p>

              <p className="rf-stat-note">Revenue excluding GST</p>
            </div>

            <div className="rf-stat">
              <p className="rf-stat-label">Sales</p>

              <p className="rf-stat-value">{saleCount}</p>

              <p className="rf-stat-note">
                {sales.length - saleCount > 0
                  ? `${sales.length - saleCount} voided, excluded`
                  : "No voids in this period"}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top products */}
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Top products</h2>

                  <p className="rf-section-subtitle">By units sold</p>
                </div>
              </div>

              <div className="p-5">
                {topProducts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-ink/55">
                    No sales in this period.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {topProducts.map(([name, qty]) => (
                      <div key={name}>
                        <div className="flex items-baseline justify-between gap-4 text-sm">
                          <span className="truncate font-medium text-ink/80">
                            {name}
                          </span>

                          <span className="shrink-0 tabular-nums text-ink/55">
                            {qty} sold
                          </span>
                        </div>

                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.05]">
                          <div
                            className="h-full rounded-full bg-indigo-700"
                            style={{
                              width: `${Math.round((qty / topQuantity) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Invoice search */}
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Find an invoice</h2>

                  <p className="rf-section-subtitle">
                    Search this period by invoice number
                  </p>
                </div>

                <Receipt size={18} className="text-ink/45" />
              </div>

              <div className="p-5">
                <div className="relative">
                  <Search
                    size={18}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/45"
                  />

                  <input
                    value={invoiceQuery}
                    onChange={(e) => setInvoiceQuery(e.target.value)}
                    placeholder="e.g. INV-26-27-0001"
                    className="rf-input pl-10 font-mono"
                  />
                </div>

                {invoiceQuery && (
                  <div className="mt-3 max-h-60 divide-y divide-ink/[0.07] overflow-y-auto rounded-xl border border-ink/10">
                    {filteredForSearch.length === 0 ? (
                      <p className="p-4 text-sm text-ink/55">
                        No matching invoices
                      </p>
                    ) : (
                      filteredForSearch.map((sale) => (
                        <div key={sale.id} className="p-4">
                          <div className="flex items-center justify-between gap-3">
                            <p className="font-mono text-xs text-ink/55">
                              {sale.invoiceNumber}
                            </p>

                            <p className="text-sm font-semibold tabular-nums text-ink/90">
                              ₹{netSaleTotal(sale).toFixed(2)}
                            </p>
                          </div>

                          <p className="mt-1 truncate text-sm text-ink/80">
                            {sale.items
                              .map(
                                (item) => `${item.productName} × ${item.quantity}`
                              )
                              .join(", ")}
                          </p>

                          <p className="mt-1 text-xs text-ink/45">
                            {new Date(sale.createdAt).toLocaleString()} ·{" "}
                            {paymentBreakdownLabel(sale)}
                            {sale.voided && (
                              <span className="ml-1 font-semibold text-red-500">
                                · VOIDED
                              </span>
                            )}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Individual sales */}
          <section className="rf-card overflow-hidden">
            <div className="rf-card-header">
              <div>
                <h2 className="rf-section-title">Individual sales</h2>

                <p className="rf-section-subtitle">
                  {sales.length} invoice{sales.length === 1 ? "" : "s"} in this
                  period
                </p>
              </div>
            </div>

            {sales.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No sales in this period"
                message="Pick a wider date range to see earlier invoices."
              />
            ) : (
              <div className="divide-y divide-ink/[0.07]">
                {sales.map((sale) => (
                  <div
                    key={sale.id}
                    className={`flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition hover:bg-paper/70 ${
                      sale.voided ? "opacity-50" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink/90">
                        {sale.items
                          .map(
                            (item) => `${item.productName} × ${item.quantity}`
                          )
                          .join(", ")}
                      </p>

                      <p className="mt-1 truncate font-mono text-[11px] text-ink/45">
                        {sale.invoiceNumber}
                      </p>

                      <p className="mt-1 text-xs text-ink/55">
                        {new Date(sale.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · {paymentBreakdownLabel(sale)}
                        {sale.voided && (
                          <span className="ml-1 font-semibold text-red-500">
                            · VOIDED
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold tabular-nums text-ink">
                        ₹{netSaleTotal(sale).toFixed(2)}
                      </span>

                      {sale.taxAmount != null && (
                        <span className="whitespace-nowrap text-xs text-ink/45">
                          incl. ₹{netSaleTax(sale).toFixed(2)} GST
                        </span>
                      )}

                      {(sale.returnedTotal ?? 0) > 0 && (
                        <span className="whitespace-nowrap text-xs font-medium text-amber-600">
                          −₹{sale.returnedTotal.toFixed(2)} refunded
                        </span>
                      )}

                      {!sale.voided && (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setReturnTarget(sale)}
                            disabled={!hasReturnableItems(sale)}
                            className="text-xs font-semibold text-indigo-700 transition hover:text-indigo-800 hover:underline disabled:cursor-not-allowed disabled:text-ink/30 disabled:no-underline"
                          >
                            Return
                          </button>

                          <button
                            type="button"
                            onClick={() => setVoidTargetId(sale.id)}
                            className="text-xs font-semibold text-red-600 transition hover:text-red-700 hover:underline"
                          >
                            Void
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={voidTargetId !== null}
        title="Void this sale"
        message="This restores the stock for every item in this sale and marks it as voided. This can't be undone."
        confirmLabel="Void sale"
        onConfirm={handleVoidConfirmed}
        onCancel={() => setVoidTargetId(null)}
      />

      <ReturnModal
        key={returnTarget?.id ?? "none"}
        sale={returnTarget}
        onClose={() => setReturnTarget(null)}
        onCreated={handleReturnCreated}
      />
    </div>
  );
}
