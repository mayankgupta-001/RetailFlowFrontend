import { useEffect, useMemo, useState } from "react";

import {
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileDown,
  IndianRupee,
  Info,
  Landmark,
  Receipt,
  ReceiptText,
  RefreshCw,
  Sigma,
  TriangleAlert,
} from "lucide-react";

import type { SaleResponse, StoreSettings } from "../types";

import { getSalesBetween, getStoreSettings } from "../api";
import { downloadCsv, toCsv } from "../utils/csv";
import { formatTaxRate } from "../utils/tax";
import { paymentBreakdownLabel } from "../utils/payments";
import {
  netItemCgst,
  netItemQuantity,
  netItemSgst,
  netItemTax,
  netItemTaxable,
  netSaleCgst,
  netSaleSgst,
  netSaleTax,
  netSaleTaxable,
  netSaleTotal,
} from "../utils/returns";

import { useToast } from "../contexts/ToastContext";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";

type PeriodMode = "month" | "custom";

/* ---------- date helpers ---------- */

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

// <input type="month"> speaks YYYY-MM.
function monthInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

function parseMonthInput(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);

  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;

  if (month < 0 || month > 11) return null;

  return { year, month };
}

// Read as local midnight, not UTC midnight, so the boundary doesn't
// shift by the browser's offset.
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

function formatDay(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

interface Period {
  /** Inclusive start, local midnight. */
  start: Date;
  /** Exclusive end, local midnight. */
  end: Date;
  label: string;
  /** Safe fragment for CSV file names. */
  suffix: string;
}

function resolvePeriod(
  mode: PeriodMode,
  monthValue: string,
  customFrom: string,
  customTo: string
): Period | null {
  if (mode === "month") {
    const parsed = parseMonthInput(monthValue);

    if (!parsed) return null;

    const start = new Date(parsed.year, parsed.month, 1);
    const end = new Date(parsed.year, parsed.month + 1, 1);

    return {
      start,
      end,
      label: formatMonth(start),
      suffix: monthInputValue(start),
    };
  }

  const from = parseDateInput(customFrom);
  const to = parseDateInput(customTo);

  if (!from || !to || to.getTime() < from.getTime()) return null;

  return {
    start: from,
    end: new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1),
    label: `${formatDay(from)} – ${formatDay(to)}`,
    suffix: `${customFrom}_to_${customTo}`,
  };
}

/* ---------- formatting ---------- */

function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/* ---------- aggregation ---------- */

interface RateRow {
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
  invoices: number;
}

interface HsnRow {
  hsn: string;
  rate: number;
  quantity: number;
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
  names: string[];
}

interface InvoiceRow {
  id: number;
  invoiceNumber: string;
  createdAt: string;
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
  total: number;
  paymentBreakdown: string;
}

interface GstSummary {
  rateRows: RateRow[];
  hsnRows: HsnRow[];
  invoices: InvoiceRow[];
  totals: {
    taxable: number;
    cgst: number;
    sgst: number;
    tax: number;
    gross: number;
    quantity: number;
    invoices: number;
  };
  untaxed: { count: number; total: number };
  missingHsnLines: number;
}

// Everything here comes from amounts the backend already decided and
// snapshotted at checkout. Nothing is recomputed: the per-line split is
// exact, so adding lines up reproduces the invoice totals to the paisa.
function summariseGst(sales: SaleResponse[]): GstSummary {
  const rateMap = new Map<
    number,
    RateRow & { saleIds: Set<number> }
  >();
  const hsnMap = new Map<string, HsnRow>();
  const invoices: InvoiceRow[] = [];

  const totals = {
    taxable: 0,
    cgst: 0,
    sgst: 0,
    tax: 0,
    gross: 0,
    quantity: 0,
    invoices: 0,
  };

  let untaxedCount = 0;
  let untaxedTotal = 0;
  let missingHsnLines = 0;

  for (const sale of sales) {
    if (sale.voided) continue;

    // Sales recorded before GST support kept no tax snapshot at all.
    // They can't appear in a GST return, so surface them separately
    // instead of quietly counting them as zero-rated.
    if (sale.taxAmount == null) {
      untaxedCount += 1;
      untaxedTotal += netSaleTotal(sale);
      continue;
    }

    invoices.push({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      createdAt: sale.createdAt,
      taxable: netSaleTaxable(sale),
      cgst: netSaleCgst(sale),
      sgst: netSaleSgst(sale),
      tax: netSaleTax(sale),
      total: netSaleTotal(sale),
      paymentBreakdown: paymentBreakdownLabel(sale),
    });

    for (const item of sale.items) {
      if (item.taxAmount == null) continue;

      // A fully returned line no longer contributes to the GST return.
      const quantity = netItemQuantity(item);

      if (quantity <= 0) continue;

      const rate = item.taxRate ?? 0;
      const taxable = netItemTaxable(item);
      const cgst = netItemCgst(item);
      const sgst = netItemSgst(item);
      const tax = netItemTax(item);

      let rateRow = rateMap.get(rate);

      if (!rateRow) {
        rateRow = {
          rate,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          tax: 0,
          invoices: 0,
          saleIds: new Set<number>(),
        };

        rateMap.set(rate, rateRow);
      }

      rateRow.taxable += taxable;
      rateRow.cgst += cgst;
      rateRow.sgst += sgst;
      rateRow.tax += tax;
      rateRow.saleIds.add(sale.id);

      // GSTR-1's HSN table is rate-wise, so one HSN sold at two rates
      // must become two rows, not one blended row.
      const hsn = item.hsnCode?.trim() ?? "";
      const hsnKey = `${hsn}|${rate}`;

      let hsnRow = hsnMap.get(hsnKey);

      if (!hsnRow) {
        hsnRow = {
          hsn,
          rate,
          quantity: 0,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          tax: 0,
          names: [],
        };

        hsnMap.set(hsnKey, hsnRow);
      }

      hsnRow.quantity += quantity;
      hsnRow.taxable += taxable;
      hsnRow.cgst += cgst;
      hsnRow.sgst += sgst;
      hsnRow.tax += tax;

      if (!hsnRow.names.includes(item.productName)) {
        hsnRow.names.push(item.productName);
      }

      if (!hsn) missingHsnLines += 1;

      totals.taxable += taxable;
      totals.cgst += cgst;
      totals.sgst += sgst;
      totals.tax += tax;
      totals.quantity += quantity;
    }
  }

  totals.gross = totals.taxable + totals.tax;
  totals.invoices = invoices.length;

  const rateRows: RateRow[] = [...rateMap.values()]
    .map(({ saleIds, ...row }) => ({
      ...row,
      invoices: saleIds.size,
    }))
    .sort((a, b) => a.rate - b.rate);

  const hsnRows = [...hsnMap.values()].sort(
    (a, b) => b.taxable - a.taxable
  );

  return {
    rateRows,
    hsnRows,
    invoices,
    totals,
    untaxed: { count: untaxedCount, total: untaxedTotal },
    missingHsnLines,
  };
}

/* ---------- presentation ---------- */

const RATE_COLORS: Record<string, string> = {
  "0": "bg-ink/20",
  "5": "bg-emerald-700",
  "12": "bg-ochre",
  "18": "bg-indigo-700",
  "28": "bg-rose-500",
};

const FALLBACK_COLORS = [
  "bg-indigo-400",
  "bg-amber-600",
  "bg-emerald-500",
  "bg-rose-400",
];

function rateColor(rate: number, index: number): string {
  return (
    RATE_COLORS[formatTaxRate(rate)] ??
    FALLBACK_COLORS[index % FALLBACK_COLORS.length]
  );
}

export default function GstReportPage() {
  const [mode, setMode] = useState<PeriodMode>("month");
  const [month, setMonth] = useState(() => monthInputValue(new Date()));

  const [customFrom, setCustomFrom] = useState(() =>
    dateInputValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  );
  const [customTo, setCustomTo] = useState(() =>
    dateInputValue(new Date())
  );

  const [sales, setSales] = useState<SaleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const { showToast } = useToast();

  const period = useMemo(
    () => resolvePeriod(mode, month, customFrom, customTo),
    [mode, month, customFrom, customTo]
  );

  // Primitive dependency for the fetch effect: a fresh Period object on
  // every render would otherwise re-run the effect endlessly.
  const rangeKey = period
    ? `${period.start.getTime()}:${period.end.getTime()}`
    : "";

  const summary = useMemo(() => summariseGst(sales), [sales]);

  useEffect(() => {
    let cancelled = false;

    getStoreSettings()
      .then((data) => {
        if (!cancelled) setSettings(data);
      })
      .catch(() => {
        // A missing settings read must not block the report; the GSTIN
        // badge and place of supply simply fall back to blank.
      })
      .finally(() => {
        if (!cancelled) setSettingsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // No valid period means no fetch. The notice above explains why,
    // and this early return keeps setState out of the effect body.
    if (!rangeKey) return;

    let cancelled = false;

    const [startMs, endMs] = rangeKey.split(":").map(Number);
    const start = new Date(startMs);
    const end = new Date(endMs);

    async function load() {
      setLoading(true);
      setError(null);

      try {
        // The endpoint's upper bound is inclusive, so ask for the first
        // moment of the *next* day/month and trim it here. Otherwise a
        // sale at exactly midnight would leak into both periods.
        const data = await getSalesBetween(start, end);

        if (cancelled) return;

        setSales(
          data.filter((sale) => {
            const created = new Date(sale.createdAt).getTime();

            return created >= startMs && created < endMs;
          })
        );
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error ? err.message : "Failed to load GST data"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [rangeKey, reloadKey]);

  const currentMonth = monthInputValue(new Date());
  const placeOfSupply = settings?.stateCode?.trim() ?? "";

  function handleRefresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  function shiftMonth(delta: number) {
    const parsed = parseMonthInput(month);

    if (!parsed) return;

    setMonth(
      monthInputValue(new Date(parsed.year, parsed.month + delta, 1))
    );
  }

  function handleModeChange(next: PeriodMode) {
    if (next === mode) return;

    if (next === "custom") {
      // Start the custom range from the month being viewed, so switching
      // modes doesn't silently jump to a different period.
      const base = resolvePeriod("month", month, customFrom, customTo);

      if (base) {
        setCustomFrom(dateInputValue(base.start));
        setCustomTo(
          dateInputValue(
            new Date(
              base.end.getFullYear(),
              base.end.getMonth(),
              base.end.getDate() - 1
            )
          )
        );
      }
    }

    setMode(next);
  }

  function handleExportRateWise() {
    if (!period || summary.rateRows.length === 0) {
      showToast("Nothing to export for this period", "info");
      return;
    }

    const csv = toCsv(
      [
        "Place Of Supply",
        "Rate (%)",
        "Taxable Value",
        "CGST Amount",
        "SGST Amount",
        "Total Tax",
        "Invoices",
      ],
      summary.rateRows.map((row) => [
        placeOfSupply,
        formatTaxRate(row.rate),
        row.taxable.toFixed(2),
        row.cgst.toFixed(2),
        row.sgst.toFixed(2),
        row.tax.toFixed(2),
        row.invoices,
      ])
    );

    downloadCsv(`gstr1-b2c-${period.suffix}.csv`, csv);

    showToast(
      `Exported ${summary.rateRows.length} rate${
        summary.rateRows.length === 1 ? "" : "s"
      }`,
      "success"
    );
  }

  function handleExportHsn() {
    if (!period || summary.hsnRows.length === 0) {
      showToast("Nothing to export for this period", "info");
      return;
    }

    const csv = toCsv(
      [
        "HSN",
        "Description",
        "UQC",
        "Total Quantity",
        "Rate (%)",
        "Taxable Value",
        "Integrated Tax Amount",
        "Central Tax Amount",
        "State/UT Tax Amount",
        "Cess Amount",
      ],
      summary.hsnRows.map((row) => [
        row.hsn || "NOT SET",
        row.names.join("; "),
        "PCS",
        row.quantity,
        formatTaxRate(row.rate),
        row.taxable.toFixed(2),
        "0.00",
        row.cgst.toFixed(2),
        row.sgst.toFixed(2),
        "0.00",
      ])
    );

    downloadCsv(`gstr1-hsn-${period.suffix}.csv`, csv);

    showToast(
      `Exported ${summary.hsnRows.length} HSN row${
        summary.hsnRows.length === 1 ? "" : "s"
      }`,
      "success"
    );
  }

  function handleExportInvoices() {
    if (!period || summary.invoices.length === 0) {
      showToast("Nothing to export for this period", "info");
      return;
    }

    const csv = toCsv(
      [
        "Invoice Number",
        "Invoice Date",
        "Taxable Value",
        "CGST Amount",
        "SGST Amount",
        "Total Tax",
        "Gross Value",
        "Payment Breakdown",
      ],
      summary.invoices.map((row) => [
        row.invoiceNumber,
        dateInputValue(new Date(row.createdAt)),
        row.taxable.toFixed(2),
        row.cgst.toFixed(2),
        row.sgst.toFixed(2),
        row.tax.toFixed(2),
        row.total.toFixed(2),
        row.paymentBreakdown,
      ])
    );

    downloadCsv(`gst-invoices-${period.suffix}.csv`, csv);

    showToast(
      `Exported ${summary.invoices.length} invoice${
        summary.invoices.length === 1 ? "" : "s"
      }`,
      "success"
    );
  }

  const rateSegments = summary.rateRows.map((row, index) => ({
    ...row,
    color: rateColor(row.rate, index),
    share:
      summary.totals.taxable > 0
        ? (row.taxable / summary.totals.taxable) * 100
        : 0,
  }));

  const effectiveRate =
    summary.totals.taxable > 0
      ? (summary.totals.tax / summary.totals.taxable) * 100
      : 0;

  const hasData = summary.totals.invoices > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ReceiptText}
        eyebrow="Reports"
        title="GST report"
        subtitle="Rate-wise and HSN-wise tax for the period, built from the amounts stored on each invoice."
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

      {/* Period controls + registration status */}
      <section className="rf-card flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-ink/10 bg-paper-light p-1">
            {(["month", "custom"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => handleModeChange(option)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === option
                    ? "bg-ink text-white"
                    : "text-ink/55 hover:bg-paper"
                }`}
              >
                {option === "month" ? "Month" : "Custom range"}
              </button>
            ))}
          </div>

          {mode === "month" ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rf-icon-button"
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>

              <input
                type="month"
                value={month}
                max={currentMonth}
                onChange={(event) => setMonth(event.target.value)}
                aria-label="Report month"
                className="rf-input w-auto py-1.5 [color-scheme:light]"
              />

              <button
                type="button"
                onClick={() => shiftMonth(1)}
                disabled={month >= currentMonth}
                className="rf-icon-button disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={customFrom}
                max={customTo}
                onChange={(event) => setCustomFrom(event.target.value)}
                aria-label="From date"
                className="rf-input w-auto py-1.5 [color-scheme:light]"
              />

              <span className="text-xs font-medium text-ink/45">to</span>

              <input
                type="date"
                value={customTo}
                min={customFrom}
                onChange={(event) => setCustomTo(event.target.value)}
                aria-label="To date"
                className="rf-input w-auto py-1.5 [color-scheme:light]"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {settingsLoaded &&
            settings &&
            (settings.gstRegistered ? (
              <span className="rf-badge-success">
                <BadgeCheck size={12} />
                GSTIN {settings.gstin}
              </span>
            ) : (
              <span className="rf-badge-warning">
                <TriangleAlert size={12} />
                GSTIN not set
              </span>
            ))}

          {placeOfSupply && (
            <span className="rf-badge-neutral">
              Place of supply {placeOfSupply}
            </span>
          )}
        </div>
      </section>

      {!settingsLoaded ? null : settings && !settings.gstRegistered ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-400/10 p-4 text-sm text-amber-800">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />

          <div>
            <p className="font-semibold">No GSTIN on file</p>

            <p className="mt-1">
              The totals below still add up, but receipts print as plain
              invoices and the place of supply is blank. Add a GSTIN in
              Settings before you file.
            </p>
          </div>
        </div>
      ) : null}

      {!period && !loading && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-400/10 p-4 text-sm text-amber-800">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />

          <p>
            Pick a valid period: the end date must be on or after the
            start date.
          </p>
        </div>
      )}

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

      {loading && period ? (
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
        period && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Taxable value</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700/10 text-indigo-800">
                    <Sigma size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {formatCurrency(summary.totals.taxable)}
                </p>

                <p className="rf-stat-note">
                  Sales value before GST
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">GST collected</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700/10 text-emerald-800">
                    <Landmark size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {formatCurrency(summary.totals.tax)}
                </p>

                <p className="rf-stat-note">
                  CGST {formatCurrency(summary.totals.cgst)} · SGST{" "}
                  {formatCurrency(summary.totals.sgst)}
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Tax invoices</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/20 text-amber-900">
                    <Receipt size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {summary.totals.invoices.toLocaleString("en-IN")}
                </p>

                <p className="rf-stat-note">
                  {summary.totals.quantity.toLocaleString("en-IN")} items ·
                  voided excluded
                </p>
              </div>

              <div className="rf-stat">
                <div className="flex items-center justify-between gap-3">
                  <p className="rf-stat-label">Gross sales</p>

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink/[0.05] text-ink/70">
                    <IndianRupee size={16} />
                  </div>
                </div>

                <p className="rf-stat-value">
                  {formatCurrency(summary.totals.gross)}
                </p>

                <p className="rf-stat-note">
                  {effectiveRate > 0
                    ? `${effectiveRate.toFixed(1)}% effective GST rate`
                    : "Tax-inclusive invoice value"}
                </p>
              </div>
            </div>

            {summary.untaxed.count > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-ink/10 bg-paper-light px-4 py-3 text-xs text-ink/55">
                <Info size={14} className="mt-0.5 shrink-0 text-ink/45" />

                <p>
                  {summary.untaxed.count} invoice
                  {summary.untaxed.count === 1 ? "" : "s"} worth{" "}
                  <span className="font-medium text-ink/80">
                    {formatCurrency(summary.untaxed.total)}
                  </span>{" "}
                  {summary.untaxed.count === 1 ? "was" : "were"} recorded
                  before GST support and{" "}
                  {summary.untaxed.count === 1 ? "is" : "are"} left out of
                  these totals.
                </p>
              </div>
            )}

            {!hasData ? (
              <div className="rf-card">
                <EmptyState
                  icon={ReceiptText}
                  title="No GST invoices in this period"
                  message="Pick another month, widen the range, or check that your products have a tax rate set."
                />
              </div>
            ) : (
              <>
                {/* Rate-wise breakup */}
                <section className="rf-card overflow-hidden">
                  <div className="rf-card-header">
                    <div>
                      <h2 className="rf-section-title">Rate-wise breakup</h2>

                      <p className="rf-section-subtitle">
                        Taxable value and tax at each GST rate
                      </p>
                    </div>

                    <span className="rf-badge-neutral">
                      <CalendarDays size={12} />
                      {period.label}
                    </span>
                  </div>

                  <div className="px-5 pt-5">
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-ink/[0.05]">
                      {rateSegments.map((row) => (
                        <div
                          key={row.rate}
                          title={`${formatTaxRate(row.rate)}% · ${formatCurrency(
                            row.taxable
                          )}`}
                          className={row.color}
                          style={{ width: `${row.share}%` }}
                        />
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                      {rateSegments.map((row) => (
                        <span
                          key={row.rate}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink/55"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${row.color}`}
                          />
                          {formatTaxRate(row.rate)}%
                          <span className="tabular-nums text-ink/45">
                            {row.share.toFixed(0)}%
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-y border-ink/[0.07] text-[11px] uppercase tracking-wider text-ink/45">
                          <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold">
                            Rate
                          </th>

                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                            Taxable value
                          </th>

                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                            CGST
                          </th>

                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                            SGST
                          </th>

                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                            Total tax
                          </th>

                          <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold">
                            Invoices
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-ink/5">
                        {rateSegments.map((row) => (
                          <tr key={row.rate} className="transition hover:bg-paper/60">
                            <td className="py-3 pl-5 pr-3">
                              <span className="inline-flex items-center gap-2 font-semibold text-ink/80">
                                <span
                                  className={`h-2 w-2 rounded-full ${row.color}`}
                                />
                                {formatTaxRate(row.rate)}%
                              </span>

                              {row.rate === 0 && (
                                <span className="ml-2 text-[11px] text-ink/45">
                                  nil rated
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/80">
                              {formatCurrency(row.taxable)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatCurrency(row.cgst)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatCurrency(row.sgst)}
                            </td>

                            <td className="px-3 py-3 text-right font-semibold tabular-nums text-ink/90">
                              {formatCurrency(row.tax)}
                            </td>

                            <td className="py-3 pl-3 pr-5 text-right tabular-nums text-ink/55">
                              {row.invoices}
                            </td>
                          </tr>
                        ))}
                      </tbody>

                      <tfoot>
                        <tr className="border-t border-ink/10 bg-paper/70 text-sm font-semibold text-ink/90">
                          <td className="py-3 pl-5 pr-3">Total</td>

                          <td className="px-3 py-3 text-right tabular-nums">
                            {formatCurrency(summary.totals.taxable)}
                          </td>

                          <td className="px-3 py-3 text-right tabular-nums">
                            {formatCurrency(summary.totals.cgst)}
                          </td>

                          <td className="px-3 py-3 text-right tabular-nums">
                            {formatCurrency(summary.totals.sgst)}
                          </td>

                          <td className="px-3 py-3 text-right tabular-nums">
                            {formatCurrency(summary.totals.tax)}
                          </td>

                          <td className="py-3 pl-3 pr-5 text-right tabular-nums">
                            {summary.totals.invoices}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>

                {/* HSN summary */}
                <section className="rf-card overflow-hidden">
                  <div className="rf-card-header">
                    <div>
                      <h2 className="rf-section-title">HSN summary</h2>

                      <p className="rf-section-subtitle">
                        Quantity and tax per HSN code and rate
                      </p>
                    </div>

                    {summary.missingHsnLines > 0 ? (
                      <span className="rf-badge-warning">
                        <TriangleAlert size={12} />
                        {summary.missingHsnLines} line
                        {summary.missingHsnLines === 1 ? "" : "s"} without HSN
                      </span>
                    ) : (
                      <span className="rf-badge-success">
                        <BadgeCheck size={12} />
                        All lines have an HSN
                      </span>
                    )}
                  </div>

                  <div className="max-h-[420px] overflow-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-ink/[0.07] text-[11px] uppercase tracking-wider text-ink/45">
                          <th scope="col" className="sticky top-0 z-10 bg-paper-light py-2.5 pl-5 pr-3 text-left font-semibold">
                            HSN
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-left font-semibold">
                            Products
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            Rate
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            Qty
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            Taxable
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            CGST
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            SGST
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light py-2.5 pl-3 pr-5 text-right font-semibold">
                            Total tax
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-ink/5">
                        {summary.hsnRows.map((row) => (
                          <tr
                            key={`${row.hsn}|${row.rate}`}
                            className="transition hover:bg-paper/60"
                          >
                            <td className="py-3 pl-5 pr-3">
                              {row.hsn ? (
                                <span className="font-mono text-xs font-semibold text-ink/80">
                                  {row.hsn}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
                                  <TriangleAlert size={12} />
                                  Not set
                                </span>
                              )}
                            </td>

                            <td className="max-w-56 px-3 py-3">
                              <span
                                className="block truncate text-ink/70"
                                title={row.names.join(", ")}
                              >
                                {row.names[0] ?? "—"}

                                {row.names.length > 1 &&
                                  ` +${row.names.length - 1}`}
                              </span>
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatTaxRate(row.rate)}%
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {row.quantity}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/80">
                              {formatCurrency(row.taxable)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatCurrency(row.cgst)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatCurrency(row.sgst)}
                            </td>

                            <td className="py-3 pl-3 pr-5 text-right font-semibold tabular-nums text-ink/90">
                              {formatCurrency(row.tax)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {summary.missingHsnLines > 0 && (
                    <p className="border-t border-ink/[0.07] px-5 py-3 text-xs text-ink/45">
                      Add an HSN code to those products so the summary
                      matches your filing.
                    </p>
                  )}
                </section>

                {/* Invoice register */}
                <section className="rf-card overflow-hidden">
                  <div className="rf-card-header">
                    <div>
                      <h2 className="rf-section-title">Invoice register</h2>

                      <p className="rf-section-subtitle">
                        Every tax invoice in the period
                      </p>
                    </div>

                    <span className="rf-badge-neutral">
                      <Receipt size={12} />
                      {summary.invoices.length} invoice
                      {summary.invoices.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="max-h-[440px] overflow-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-ink/[0.07] text-[11px] uppercase tracking-wider text-ink/45">
                          <th scope="col" className="sticky top-0 z-10 bg-paper-light py-2.5 pl-5 pr-3 text-left font-semibold">
                            Invoice
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-left font-semibold">
                            Date
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            Taxable
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            CGST
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            SGST
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            Total tax
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light px-3 py-2.5 text-right font-semibold">
                            Gross
                          </th>

                          <th scope="col" className="sticky top-0 z-10 bg-paper-light py-2.5 pl-3 pr-5 text-right font-semibold">
                            Payment
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-ink/5">
                        {summary.invoices.map((row) => (
                          <tr
                            key={row.id}
                            className="transition hover:bg-paper/60"
                          >
                            <td className="py-3 pl-5 pr-3">
                              <span className="whitespace-nowrap font-mono text-xs font-semibold text-ink/80">
                                {row.invoiceNumber}
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-3 py-3 text-ink/55">
                              {formatDay(new Date(row.createdAt))}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/80">
                              {formatCurrency(row.taxable)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatCurrency(row.cgst)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/55">
                              {formatCurrency(row.sgst)}
                            </td>

                            <td className="px-3 py-3 text-right tabular-nums text-ink/80">
                              {formatCurrency(row.tax)}
                            </td>

                            <td className="px-3 py-3 text-right font-semibold tabular-nums text-ink/90">
                              {formatCurrency(row.total)}
                            </td>

                            <td className="max-w-[220px] py-3 pl-3 pr-5 text-right text-xs font-medium leading-relaxed text-ink/55">
                              {row.paymentBreakdown}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Exports */}
                <section className="rf-card">
                  <div className="rf-card-header">
                    <div>
                      <h2 className="rf-section-title">Export</h2>

                      <p className="rf-section-subtitle">
                        {period.label} · UTF-8 CSV
                      </p>
                    </div>

                    <FileDown size={18} className="text-ink/45" />
                  </div>

                  <div className="grid gap-3 p-5 lg:grid-cols-3">
                    <button
                      type="button"
                      onClick={handleExportRateWise}
                      className="flex items-start gap-3 rounded-xl border border-ink/10 p-4 text-left transition hover:border-indigo-700/40 hover:bg-indigo-700/[0.04]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-700/10 text-indigo-800">
                        <Landmark size={16} />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink/90">
                          Rate-wise · GSTR-1 §7
                        </p>

                        <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
                          Place of supply, taxable value, CGST and SGST for
                          each rate.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportHsn}
                      className="flex items-start gap-3 rounded-xl border border-ink/10 p-4 text-left transition hover:border-indigo-700/40 hover:bg-indigo-700/[0.04]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700/10 text-emerald-800">
                        <Sigma size={16} />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink/90">
                          HSN summary · Table 12
                        </p>

                        <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
                          Quantity, taxable value and tax per HSN and rate.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportInvoices}
                      className="flex items-start gap-3 rounded-xl border border-ink/10 p-4 text-left transition hover:border-indigo-700/40 hover:bg-indigo-700/[0.04]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-900">
                        <Receipt size={16} />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink/90">
                          Invoice register
                        </p>

                        <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
                          Every tax invoice with its tax split, for
                          reconciliation.
                        </p>
                      </div>
                    </button>
                  </div>

                  <p className="border-t border-ink/[0.07] px-5 py-3 text-xs leading-relaxed text-ink/45">
                    Place of supply and GSTIN come from Settings. These are
                    working sheets — review the totals before uploading them
                    to the GST portal.
                  </p>
                </section>
              </>
            )}
          </>
        )
      )}
    </div>
  );
}
