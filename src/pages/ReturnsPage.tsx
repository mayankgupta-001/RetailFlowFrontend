import { useEffect, useState } from "react";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

import type {
  SaleReturnResponse,
  SaleReturnStatus,
  StoreSettings,
} from "../types";

import {
  approveReturn,
  getReturns,
  getStoreSettings,
  rejectReturn,
} from "../api";

import { openCreditNoteWindow } from "../utils/receipt";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";

import { useToast } from "../contexts/ToastContext";

type StatusFilter = SaleReturnStatus | "ALL";

const PAGE_SIZE = 10;

const filters: { value: StatusFilter; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ALL", label: "All" },
];

const statusStyles: Record<SaleReturnStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-red-50 text-red-600",
};

function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

interface ReturnsPageProps {
  /** Approving a return restocks items, so the shared product list refreshes. */
  onStockChanged?: () => void;
}

export default function ReturnsPage({ onStockChanged }: ReturnsPageProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("PENDING");
  const [returns, setReturns] = useState<SaleReturnResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [store, setStore] = useState<StoreSettings | null>(null);
  const [actionId, setActionId] = useState<number | null>(null);

  const [rejectTarget, setRejectTarget] = useState<SaleReturnResponse | null>(
    null
  );
  const [rejectReason, setRejectReason] = useState("");

  const { showToast } = useToast();

  useEffect(() => {
    let cancelled = false;

    getStoreSettings()
      .then((data) => {
        if (!cancelled) setStore(data);
      })
      .catch(() => {
        // Printing still works without store details.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        const data = await getReturns({
          status: statusFilter === "ALL" ? undefined : statusFilter,
          query: query.trim() || undefined,
          page,
          size: PAGE_SIZE,
        });

        if (cancelled) return;

        // Approving the last row of a page can leave it empty. Step back
        // one page instead of showing a misleading "no returns" state.
        if (
          data.content.length === 0 &&
          data.totalPages > 0 &&
          page >= data.totalPages
        ) {
          setPage(data.totalPages - 1);
          return;
        }

        setReturns(data.content);
        setTotalPages(data.totalPages);
        setTotalElements(data.totalElements);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load returns"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [statusFilter, query, page, reloadKey]);

  async function handleApprove(saleReturn: SaleReturnResponse) {
    setActionId(saleReturn.id);

    try {
      await approveReturn(saleReturn.id);
      showToast(
        `Return ${saleReturn.returnNumber} approved and refund recorded`,
        "success"
      );
      onStockChanged?.();
      setReloadKey((key) => key + 1);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to approve return",
        "error"
      );
    } finally {
      setActionId(null);
    }
  }

  async function handleRejectConfirmed() {
    if (!rejectTarget) return;

    setActionId(rejectTarget.id);

    try {
      await rejectReturn(rejectTarget.id, rejectReason.trim() || undefined);
      showToast(`Return ${rejectTarget.returnNumber} rejected`, "success");
      setRejectTarget(null);
      setRejectReason("");
      setReloadKey((key) => key + 1);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to reject return",
        "error"
      );
    } finally {
      setActionId(null);
    }
  }

  function handlePrint(saleReturn: SaleReturnResponse) {
    if (!openCreditNoteWindow(saleReturn, { store, duplicate: true })) {
      showToast("Pop-up blocked. Allow pop-ups to print credit notes.", "error");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={RotateCcw}
        eyebrow="Administration"
        title="Returns & refunds"
        subtitle="Review cashier requests. Stock and money only move when a return is approved."
        actions={
          <>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              {filters.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(filter.value);
                    setPage(0);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === filter.value
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
              className="rf-button-secondary"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </>
        }
      />

      <div className="rf-card p-5">
        <label className="rf-label" htmlFor="returns-search">
          Search returns
        </label>

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            id="returns-search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            placeholder="Return number, invoice number or requester..."
            className="rf-input pl-10"
          />
        </div>

        <p className="mt-2 text-xs text-slate-400">
          {totalElements} return{totalElements === 1 ? "" : "s"} match this
          filter.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((item) => (
            <div key={item} className="rf-card animate-pulse space-y-3 p-5">
              <div className="h-4 w-48 rounded bg-slate-200" />
              <div className="h-3 w-32 rounded bg-slate-100" />
              <div className="h-3 w-64 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {!loading && !error && (
        <>
          {returns.length === 0 ? (
            <div className="rf-card">
              <EmptyState
                icon={RotateCcw}
                title={
                  statusFilter === "PENDING"
                    ? "No pending returns"
                    : "No returns found"
                }
                message={
                  statusFilter === "PENDING"
                    ? "Cashier return requests will appear here for approval."
                    : "Nothing matches this filter yet."
                }
              />
            </div>
          ) : (
            <div className="space-y-4">
              {returns.map((saleReturn) => (
                <article key={saleReturn.id} className="rf-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-sm font-semibold text-slate-800">
                          {saleReturn.returnNumber}
                        </p>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                            statusStyles[saleReturn.status]
                          }`}
                        >
                          {saleReturn.status === "PENDING" && (
                            <Clock size={11} />
                          )}
                          {saleReturn.status === "APPROVED" && (
                            <Check size={11} />
                          )}
                          {saleReturn.status === "REJECTED" && <X size={11} />}
                          {saleReturn.status}
                        </span>

                        {saleReturn.creditNoteNumber && (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-600">
                            {saleReturn.creditNoteNumber}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-slate-500">
                        Invoice{" "}
                        <span className="font-mono">
                          {saleReturn.invoiceNumber}
                        </span>{" "}
                        · {new Date(saleReturn.createdAt).toLocaleString()}
                        {saleReturn.createdBy
                          ? ` · requested by ${saleReturn.createdBy}`
                          : ""}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-bold tabular-nums text-slate-900">
                        {formatCurrency(saleReturn.refundAmount)}
                      </p>

                      <p className="text-xs text-slate-500">
                        {saleReturn.refundMethod} ·{" "}
                        {saleReturn.restocked ? "restocked" : "not restocked"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                          <th className="rf-th">Item</th>
                          <th className="rf-th text-right">Qty</th>
                          <th className="rf-th text-right">Refund</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {saleReturn.items.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-2 text-slate-700">
                              {item.productName}
                            </td>

                            <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                              {item.quantity}
                            </td>

                            <td className="px-4 py-2 text-right tabular-nums text-slate-800">
                              {formatCurrency(item.refundAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                    <div className="space-y-1 text-xs text-slate-500">
                      {saleReturn.reason && (
                        <p>
                          Reason:{" "}
                          <span className="text-slate-700">
                            {saleReturn.reason}
                          </span>
                        </p>
                      )}

                      {saleReturn.reviewedBy && (
                        <p>
                          Reviewed by {saleReturn.reviewedBy}
                          {saleReturn.reviewedAt
                            ? ` · ${new Date(
                                saleReturn.reviewedAt
                              ).toLocaleString()}`
                            : ""}
                        </p>
                      )}

                      {saleReturn.rejectionReason && (
                        <p className="text-red-600">
                          Rejected: {saleReturn.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {saleReturn.status === "APPROVED" && (
                        <button
                          type="button"
                          onClick={() => handlePrint(saleReturn)}
                          className="rf-button-secondary"
                        >
                          <Printer size={15} />
                          Credit note
                        </button>
                      )}

                      {saleReturn.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(saleReturn);
                              setRejectReason("");
                            }}
                            disabled={actionId === saleReturn.id}
                            className="rf-button-secondary text-red-600"
                          >
                            <X size={15} />
                            Reject
                          </button>

                          <button
                            type="button"
                            onClick={() => handleApprove(saleReturn)}
                            disabled={actionId === saleReturn.id}
                            className="rf-button-primary"
                          >
                            <Check size={15} />
                            {actionId === saleReturn.id
                              ? "Approving..."
                              : "Approve"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {totalElements > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs text-slate-500">
                Page {page + 1} of {Math.max(totalPages, 1)} ·{" "}
                {totalElements} return{totalElements === 1 ? "" : "s"}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  disabled={page === 0 || loading}
                  className="rf-button-secondary"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPage((current) =>
                      Math.min(Math.max(totalPages - 1, 0), current + 1)
                    )
                  }
                  disabled={page >= totalPages - 1 || loading}
                  className="rf-button-secondary"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Reject return"
          onClick={() => setRejectTarget(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Reject return
                </h3>

                <p className="mt-0.5 font-mono text-xs text-slate-400">
                  {rejectTarget.returnNumber}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rf-icon-button -mr-2"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 px-6 py-5">
              <label className="rf-label" htmlFor="reject-reason">
                Reason (optional)
              </label>

              <textarea
                id="reject-reason"
                value={rejectReason}
                maxLength={255}
                rows={3}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Why is this return being rejected?"
                className="rf-input resize-none"
              />

              <p className="text-xs text-slate-500">
                Rejecting releases the reserved quantity so the item can be
                returned again or the sale can be voided.
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rf-button-secondary"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleRejectConfirmed}
                disabled={actionId === rejectTarget.id}
                className="rf-button-primary bg-red-600 hover:bg-red-700"
              >
                {actionId === rejectTarget.id ? "Rejecting..." : "Reject return"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
