import { useEffect, useState } from "react";

import {
  CalendarDays,
  Download,
  IndianRupee,
  Package,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";

import type {
  RefundMethod,
  ReturnsReportResponse,
  SaleReturnStatus,
} from "../types";

import { getReturnsForExport, getReturnsReport } from "../api";
import { downloadCsv, toCsv } from "../utils/csv";

import { useToast } from "../contexts/ToastContext";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";

type RangePreset = "today" | "month" | "custom";

const presets: { value: RangePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom" },
];

const refundMethodMeta: Record<RefundMethod, { label: string; tint: string }> = {
  CASH: { label: "Cash", tint: "bg-emerald-700/10 text-emerald-800" },
  UPI: { label: "UPI", tint: "bg-indigo-700/10 text-indigo-800" },
  CARD: { label: "Card", tint: "bg-amber-400/20 text-amber-900" },
  ORIGINAL: { label: "Original method", tint: "bg-ink/[0.05] text-ink/70" },
};

/* ---------- date helpers ---------- */

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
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

function presetRange(preset: "today" | "month"): { from: Date; to: Date } {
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

function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDay(value: string): string {
  // LocalDate arrives as YYYY-MM-DD; render it as a readable day without
  // letting the browser shift it across a timezone boundary.
  const date = parseDateInput(value);

  if (!date) return value;

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatRate(rate: number | null): string {
  return rate === null ? "—" : `${rate.toFixed(2)}%`;
}

export default function ReturnsReportPage() {
  const [preset, setPreset] = useState<RangePreset>("month");
  const [customFrom, setCustomFrom] = useState(() =>
    toDateInputValue(new Date())
  );
  const [customTo, setCustomTo] = useState(() =>
    toDateInputValue(new Date())
  );

  const [report, setReport] = useState<ReturnsReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [exportStatus, setExportStatus] = useState<SaleReturnStatus | "ALL">(
    "ALL"
  );
  const [exporting, setExporting] = useState(false);

  const { showToast } = useToast();

  function getActiveRange(): { from: Date; to: Date } | null {
    if (preset !== "custom") {
      return presetRange(preset);
    }

    const from = parseDateInput(customFrom);
    const to = parseDateInput(customTo);

    if (!from || !to) return null;

    to.setHours(23, 59, 59, 999);

    return { from, to };
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const range = getActiveRange();

      if (!range) {
        setLoading(false);
        setError("Pick both dates first");
        return;
      }

      if (range.to.getTime() < range.from.getTime()) {
        setLoading(false);
        setError("The end date can't be before the start date");
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const data = await getReturnsReport(range.from, range.to);

        if (!cancelled) setReport(data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load the report"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customFrom, customTo, reloadKey]);

  function handleRefresh() {
    setReloadKey((key) => key + 1);
  }

  async function handleExport() {
    const range = getActiveRange();

    if (!range) {
      showToast("Pick both dates first", "error");
      return;
    }

    if (range.to.getTime() < range.from.getTime()) {
      showToast("The end date can't be before the start date", "error");
      return;
    }

    setExporting(true);

    try {
      const status = exportStatus === "ALL" ? undefined : exportStatus;
      const rows = await getReturnsForExport(
        range.from,
        range.to,
        status
      );

      if (rows.length === 0) {
        showToast("No returns in that range", "info");
        return;
      }

      const csvRows = rows.flatMap((saleReturn) => {
        const lines =
          saleReturn.items.length > 0 ? saleReturn.items : [null];

        return lines.map((line) => [
          saleReturn.returnNumber,
          saleReturn.creditNoteNumber ?? "",
          saleReturn.invoiceNumber,
          saleReturn.status,
          saleReturn.reason ?? "",
          saleReturn.refundMethod,
          saleReturn.restocked ? "Yes" : "No",
          line?.productName ?? "",
          line?.barcode ?? "",
          line?.quantity ?? 0,
          line ? line.refundAmount.toFixed(2) : "",
          saleReturn.refundAmount.toFixed(2),
          saleReturn.createdBy ?? "",
          new Date(saleReturn.createdAt).toLocaleString(),
          saleReturn.reviewedBy ?? "",
          saleReturn.reviewedAt
            ? new Date(saleReturn.reviewedAt).toLocaleString()
            : "",
        ]);
      });

      const csv = toCsv(
        [
          "Return number",
          "Credit note",
          "Invoice",
          "Status",
          "Reason",
          "Refund method",
          "Restocked",
          "Product",
          "Barcode",
          "Quantity",
          "Line refund incl. GST (INR)",
          "Return refund incl. GST (INR)",
          "Requested by",
          "Requested at",
          "Reviewed by",
          "Reviewed at",
        ],
        csvRows
      );

      downloadCsv(
        `retailflow-returns-${toDateInputValue(
          range.from
        )}_to_${toDateInputValue(range.to)}.csv`,
        csv
      );

      showToast(
        `Exported ${rows.length} return${rows.length === 1 ? "" : "s"}`,
        "success"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Export failed",
        "error"
      );
    } finally {
      setExporting(false);
    }
  }

  const summary = report?.summary;

  const methodRows =
    report?.byMethod.filter(
      (entry) =>
        entry.returns > 0 || entry.units > 0 || entry.refundAmount > 0
    ) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={RotateCcw}
        eyebrow="Administration"
        title="Returns report"
        subtitle="Refunds by method, reason, product, cashier and day, with ITC-aware damaged-stock margin impact."
        actions={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="rf-button-secondary"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      {/* Range picker */}
      <section className="rf-card">
        <div className="rf-card-header">
          <div>
            <h2 className="rf-section-title">Report window</h2>

            <p className="rf-section-subtitle">
              Returns requested in the window · dates are local
            </p>
          </div>

          <CalendarDays size={18} className="text-ink/45" />
        </div>

        <div className="grid gap-4 p-5 lg:grid-cols-[auto_1fr] lg:items-end">
          <div className="flex items-center gap-0.5 rounded-full border border-ink/10 bg-paper-light p-0.5">
            {presets.map((entry) => (
              <button
                key={entry.value}
                type="button"
                onClick={() => setPreset(entry.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  entry.value === preset
                    ? "bg-ink text-white"
                    : "text-ink/55 hover:bg-ink/[0.05] hover:text-ink/80"
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {preset === "custom" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="returns-from"
                  className="text-[11px] font-medium text-ink/55"
                >
                  From
                </label>

                <input
                  id="returns-from"
                  type="date"
                  value={customFrom}
                  max={customTo}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className="rf-input"
                />
              </div>

              <div>
                <label
                  htmlFor="returns-to"
                  className="text-[11px] font-medium text-ink/55"
                >
                  To
                </label>

                <input
                  id="returns-to"
                  type="date"
                  value={customTo}
                  min={customFrom}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className="rf-input"
                />
              </div>
            </div>
          ) : (
            <p className="rf-hint lg:pb-2">
              {preset === "today"
                ? "Showing returns requested today."
                : "Showing returns requested since the first of this month."}
            </p>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-4 text-sm text-red-700">
          <p>{error}</p>

          <button
            type="button"
            onClick={handleRefresh}
            className="mt-2.5 inline-flex items-center gap-1 rounded-md border border-red-600/25 bg-paper-light px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-600/10"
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

          <div className="rf-card h-72 animate-pulse bg-paper" />
        </>
      ) : (
        !error &&
        report &&
        summary && (
          <>
            {/* Headline numbers */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Refunded in window</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700/10 text-indigo-800">
                    <IndianRupee size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {formatCurrency(summary.refundTotal)}
                </p>

                <p className="rf-stat-note">
                  {formatCurrency(summary.refundedTaxable)} taxable value ·{" "}
                  {formatCurrency(summary.refundedTax)} GST
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Returns</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink/[0.05] text-ink/70">
                    <RotateCcw size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">{summary.totalReturns}</p>

                <p className="rf-stat-note">
                  {summary.approvedReturns} approved ·{" "}
                  {summary.pendingReturns} pending ·{" "}
                  {summary.rejectedReturns} rejected
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Return rate</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700/10 text-emerald-800">
                    <Package size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {formatRate(summary.returnRatePct)}
                </p>

                <p className="rf-stat-note">
                  {summary.refundedUnits.toLocaleString("en-IN")} returned of{" "}
                  {summary.soldUnits.toLocaleString("en-IN")} sold
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Damaged cost (ITC-aware)</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600/10 text-red-700">
                    <TriangleAlert size={16} />
                  </div>
                </div>

                <p
                  className={`rf-stat-value ${
                    summary.damagedCost > 0 ? "text-red-600" : ""
                  }`}
                >
                  {formatCurrency(summary.damagedCost)}
                </p>

                <p className="rf-stat-note">
                  {summary.damagedUnits} unit
                  {summary.damagedUnits === 1 ? "" : "s"} refunded but not
                  restocked · ITC-aware cost
                  {summary.damagedCostedUnits < summary.damagedUnits
                    ? ` · ${summary.damagedUnits - summary.damagedCostedUnits} without cost`
                    : ""}
                </p>
              </div>
            </div>

            {/* Refund method + reason */}
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <section className="rf-card overflow-hidden">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Refunds by method</h2>

                    <p className="rf-section-subtitle">
                      Approved returns only
                    </p>
                  </div>
                </div>

                {methodRows.length === 0 ? (
                  <EmptyState
                    icon={IndianRupee}
                    title="No approved refunds"
                    message="Approved returns in this window appear here by refund method."
                  />
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-ink/[0.07] text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                        <th className="px-5 py-2.5">Method</th>
                        <th className="px-3 py-2.5 text-right">Returns</th>
                        <th className="px-3 py-2.5 text-right">Units</th>
                        <th className="px-5 py-2.5 text-right">Refund</th>
                      </tr>
                    </thead>

                    <tbody>
                      {methodRows.map((entry) => {
                        const meta = refundMethodMeta[entry.method];

                        return (
                          <tr
                            key={entry.method}
                            className="border-b border-ink/[0.06] last:border-0"
                          >
                            <td className="px-5 py-2.5">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${meta.tint}`}
                              >
                                {meta.label}
                              </span>
                            </td>

                            <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                              {entry.returns}
                            </td>

                            <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                              {entry.units}
                            </td>

                            <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink">
                              {formatCurrency(entry.refundAmount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="rf-card overflow-hidden">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Refunds by reason</h2>

                    <p className="rf-section-subtitle">
                      Grouped case-insensitively · approved returns only
                    </p>
                  </div>
                </div>

                {report.byReason.length === 0 ? (
                  <EmptyState
                    icon={RotateCcw}
                    title="No approved refunds"
                    message="Reasons appear once returns are approved."
                  />
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-ink/[0.07] text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                        <th className="px-5 py-2.5">Reason</th>
                        <th className="px-3 py-2.5 text-right">Returns</th>
                        <th className="px-3 py-2.5 text-right">Units</th>
                        <th className="px-5 py-2.5 text-right">Refund</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.byReason.map((entry) => (
                        <tr
                          key={entry.reason}
                          className="border-b border-ink/[0.06] last:border-0"
                        >
                          <td className="max-w-48 truncate px-5 py-2.5 font-medium text-ink/80">
                            {entry.reason}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                            {entry.returns}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                            {entry.units}
                          </td>

                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink">
                            {formatCurrency(entry.refundAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>

            {/* Products */}
            <section className="rf-card overflow-hidden">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Returns by product</h2>

                  <p className="rf-section-subtitle">
                    Return rate is returned units ÷ units sold in the same window
                  </p>
                </div>

                <span className="rf-badge-neutral">
                  {report.byProduct.length} product
                  {report.byProduct.length === 1 ? "" : "s"}
                </span>
              </div>

              {report.byProduct.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="No approved returns"
                  message="Returned products appear once a return is approved."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-ink/[0.07] text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                        <th className="px-5 py-2.5">Product</th>
                        <th className="px-3 py-2.5 text-right">Returned</th>
                        <th className="px-3 py-2.5 text-right">Sold</th>
                        <th className="px-3 py-2.5 text-right">Return rate</th>
                        <th className="px-3 py-2.5 text-right">Damaged</th>
                        <th className="px-3 py-2.5 text-right">
                          Damaged cost (ITC-aware)
                        </th>
                        <th className="px-5 py-2.5 text-right">Refund</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.byProduct.map((entry) => (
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
                            {formatRate(entry.returnRatePct)}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                            {entry.damagedUnits > 0 ? entry.damagedUnits : "—"}
                          </td>

                          <td
                            className={`px-3 py-2.5 text-right tabular-nums ${
                              entry.damagedCost > 0
                                ? "text-red-600"
                                : "text-ink/45"
                            }`}
                          >
                            {entry.damagedCost > 0
                              ? formatCurrency(entry.damagedCost)
                              : "—"}
                          </td>

                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink">
                            {formatCurrency(entry.refundAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Cashier + day */}
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <section className="rf-card overflow-hidden">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Returns by cashier</h2>

                    <p className="rf-section-subtitle">
                      Who requested the return
                    </p>
                  </div>
                </div>

                {report.byCashier.length === 0 ? (
                  <EmptyState
                    icon={RotateCcw}
                    title="No returns in this window"
                    message="Requests appear here as soon as they are created."
                  />
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-ink/[0.07] text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                        <th className="px-5 py-2.5">Cashier</th>
                        <th className="px-3 py-2.5 text-right">Total</th>
                        <th className="px-3 py-2.5 text-right">Approved</th>
                        <th className="px-3 py-2.5 text-right">Pending</th>
                        <th className="px-5 py-2.5 text-right">Refund</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.byCashier.map((entry) => (
                        <tr
                          key={entry.cashier}
                          className="border-b border-ink/[0.06] last:border-0"
                        >
                          <td className="max-w-40 truncate px-5 py-2.5 font-medium text-ink/80">
                            {entry.cashier}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                            {entry.returns}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                            {entry.approvedReturns}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-amber-700">
                            {entry.pendingReturns}
                          </td>

                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink">
                            {formatCurrency(entry.refundAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="rf-card overflow-hidden">
                <div className="rf-card-header">
                  <div>
                    <h2 className="rf-section-title">Refunds by day</h2>

                    <p className="rf-section-subtitle">
                      Approved refunds by request date
                    </p>
                  </div>
                </div>

                {report.byDay.length === 0 ? (
                  <EmptyState
                    icon={CalendarDays}
                    title="No approved refunds"
                    message="Daily totals appear once returns are approved."
                  />
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-ink/[0.07] text-left text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                        <th className="px-5 py-2.5">Day</th>
                        <th className="px-3 py-2.5 text-right">Returns</th>
                        <th className="px-3 py-2.5 text-right">Units</th>
                        <th className="px-5 py-2.5 text-right">Refund</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.byDay.map((entry) => (
                        <tr
                          key={entry.date}
                          className="border-b border-ink/[0.06] last:border-0"
                        >
                          <td className="px-5 py-2.5 font-medium text-ink/80">
                            {formatDay(entry.date)}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                            {entry.returns}
                          </td>

                          <td className="px-3 py-2.5 text-right tabular-nums text-ink/70">
                            {entry.units}
                          </td>

                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink">
                            {formatCurrency(entry.refundAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>

            {/* CSV export */}
            <section className="rf-card">
              <div className="rf-card-header">
                <div>
                  <h2 className="rf-section-title">Export returns CSV</h2>

                  <p className="rf-section-subtitle">
                    Credit notes, one row per returned line
                  </p>
                </div>

                <Download size={18} className="text-ink/45" />
              </div>

              <div className="p-5">
                <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div>
                    <label
                      htmlFor="export-status"
                      className="text-[11px] font-medium text-ink/55"
                    >
                      Status
                    </label>

                    <select
                      id="export-status"
                      value={exportStatus}
                      onChange={(event) =>
                        setExportStatus(
                          event.target.value as SaleReturnStatus | "ALL"
                        )
                      }
                      className="rf-input"
                    >
                      <option value="ALL">All statuses</option>
                      <option value="PENDING">Pending</option>
                      <option value="APPROVED">Approved</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={exporting}
                    className="rf-button-primary justify-center sm:h-10"
                  >
                    {exporting ? "Preparing…" : "Export CSV"}
                  </button>
                </div>

                <p className="rf-hint mt-4">
                  The file covers the selected window and status. Only approved
                  returns move money and stock; pending and rejected rows are
                  kept for the audit trail.
                </p>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
