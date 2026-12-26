import { useEffect, useState } from "react";

import { RotateCcw, X } from "lucide-react";

import type {
  RefundMethod,
  SaleItemResponse,
  SaleResponse,
  SaleReturnResponse,
} from "../types";

import { createReturn } from "../api";

import { returnableQuantity } from "../utils/returns";

import { useAuth } from "../contexts/AuthContext";

interface ReturnModalProps {
  sale: SaleResponse | null;
  onClose: () => void;
  /** Called after the backend accepts the request. */
  onCreated: (saleReturn: SaleReturnResponse) => void;
}

const refundMethods: { value: RefundMethod; label: string }[] = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "CARD", label: "Card" },
  { value: "ORIGINAL", label: "Original payment method" },
];

function defaultMethod(sale: SaleResponse | null): RefundMethod {
  if (!sale) return "CASH";

  return sale.paymentMethod === "UPI" || sale.paymentMethod === "CARD"
    ? sale.paymentMethod
    : "CASH";
}

function lineNet(item: SaleItemResponse): number {
  const taxed = (item.taxableAmount ?? 0) + (item.taxAmount ?? 0);

  return taxed > 0 ? taxed : item.subtotal;
}

/*
 * Preview of the backend's refund. The backend is the source of truth;
 * this only mirrors its "last return of a line refunds the remainder"
 * rule so the cashier sees a sensible number before submitting.
 */
function estimateRefund(item: SaleItemResponse, quantity: number): number {
  const remaining = returnableQuantity(item);

  if (remaining <= 0 || quantity <= 0) return 0;

  const net = lineNet(item);
  const unit = item.quantity > 0 ? net / item.quantity : 0;
  const pendingUnits = item.pendingReturnQuantity ?? 0;
  const remainingValue = Math.max(
    0,
    net - (item.refundedAmount ?? 0) - unit * pendingUnits
  );

  if (quantity >= remaining) {
    return Math.round(remainingValue * 100) / 100;
  }

  return Math.round((remainingValue / remaining) * quantity * 100) / 100;
}

function formatCurrency(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// One key per opened return form. A retry after a timeout returns the
// original request instead of reserving the units twice.
function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `rr-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export default function ReturnModal({
  sale,
  onClose,
  onCreated,
}: ReturnModalProps) {
  const { isAdmin } = useAuth();

  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [reason, setReason] = useState("");
  const [refundMethod, setRefundMethod] = useState<RefundMethod>(
    defaultMethod(sale)
  );
  const [restocked, setRestocked] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(createIdempotencyKey);

  // The parent remounts this component per invoice (keyed), so the form
  // starts fresh without a state-syncing effect.

  // Lock background scrolling and close on Escape.
  useEffect(() => {
    if (!sale) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [sale, onClose]);

  if (!sale) return null;

  // ORIGINAL resolves through the legacy single paymentMethod field.
  // Split sales intentionally have null there, and the backend rejects
  // ORIGINAL for them, so only offer a concrete refund method instead.
  const availableRefundMethods = sale.paymentMethod
    ? refundMethods
    : refundMethods.filter((method) => method.value !== "ORIGINAL");

  const selectedLines = sale.items
    .map((item) => ({ item, quantity: quantities[item.id] ?? 0 }))
    .filter((line) => line.quantity > 0);

  const totalQuantity = selectedLines.reduce(
    (sum, line) => sum + line.quantity,
    0
  );

  const refundTotal = selectedLines.reduce(
    (sum, line) => sum + estimateRefund(line.item, line.quantity),
    0
  );

  function setQuantity(item: SaleItemResponse, value: number) {
    const max = returnableQuantity(item);
    const next = Number.isFinite(value)
      ? Math.min(Math.max(0, Math.floor(value)), max)
      : 0;

    setQuantities((prev) => ({ ...prev, [item.id]: next }));
    setError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (selectedLines.length === 0) {
      setError("Pick at least one item and a quantity to return.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await createReturn(
        sale!.id,
        {
          items: selectedLines.map((line) => ({
            saleItemId: line.item.id,
            quantity: line.quantity,
          })),
          reason: reason.trim() || undefined,
          refundMethod,
          restocked,
        },
        idempotencyKey
      );

      onCreated(result);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create the return"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create return"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-ink/15 bg-paper-light shadow-[6px_6px_0_0_rgba(22,23,19,0.12)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink/[0.07] px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-ink">
              Return items
            </h3>

            <p className="mt-0.5 font-mono text-xs text-ink/45">
              {sale.invoiceNumber} · {formatCurrency(sale.total)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rf-icon-button -mr-2"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-600/25 bg-red-600/10 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <div>
            <p className="rf-label">Items to return</p>

            <div className="divide-y divide-ink/[0.07] overflow-hidden rounded-xl border border-ink/10">
              {sale.items.map((item) => {
                const remaining = returnableQuantity(item);
                const selected = quantities[item.id] ?? 0;
                const refund = estimateRefund(item, selected);

                return (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-center gap-3 p-3 ${
                      remaining === 0 ? "bg-paper/70 opacity-60" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink/90">
                        {item.productName}
                      </p>

                      <p className="mt-0.5 text-xs text-ink/55">
                        Sold {item.quantity}
                        {(item.returnedQuantity ?? 0) > 0 &&
                          ` · returned ${item.returnedQuantity}`}
                        {(item.pendingReturnQuantity ?? 0) > 0 &&
                          ` · pending ${item.pendingReturnQuantity}`}
                        {` · available ${remaining}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={remaining}
                        step={1}
                        value={selected === 0 ? "" : selected}
                        placeholder="0"
                        disabled={remaining === 0}
                        onChange={(event) =>
                          setQuantity(item, Number(event.target.value))
                        }
                        aria-label={`Quantity of ${item.productName} to return`}
                        className="rf-input w-20 text-center tabular-nums"
                      />

                      <span className="w-24 text-right text-sm tabular-nums text-ink/70">
                        {formatCurrency(refund)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="rf-label" htmlFor="return-method">
                Refund method
              </label>

              <select
                id="return-method"
                value={refundMethod}
                onChange={(event) =>
                  setRefundMethod(event.target.value as RefundMethod)
                }
                className="rf-input"
              >
                {availableRefundMethods.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="rf-label" htmlFor="return-reason">
                Reason (optional)
              </label>

              <input
                id="return-reason"
                value={reason}
                maxLength={255}
                onChange={(event) => setReason(event.target.value)}
                placeholder="e.g. Wrong size"
                className="rf-input"
              />
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-ink/10 p-3">
            <input
              type="checkbox"
              checked={restocked}
              onChange={(event) => setRestocked(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-ink/20"
            />

            <span>
              <span className="block text-sm font-medium text-ink/90">
                Restock these items
              </span>

              <span className="mt-0.5 block text-xs text-ink/55">
                Turn this off for damaged goods: the customer is still refunded,
                but the units are not put back on the shelf.
              </span>
            </span>
          </label>

          <p className="rounded-xl bg-paper p-3 text-xs leading-relaxed text-ink/55">
            {isAdmin
              ? "As an admin, this return is approved immediately: stock and money move now."
              : "This request waits for an admin to approve it. Stock and money only move after approval."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/[0.07] bg-paper/60 px-6 py-4">
          <div className="text-sm">
            <span className="text-ink/55">Refund preview: </span>

            <span className="font-semibold tabular-nums text-ink">
              {formatCurrency(refundTotal)}
            </span>

            <span className="ml-1 text-xs text-ink/45">
              ({totalQuantity} item{totalQuantity === 1 ? "" : "s"})
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rf-button-secondary"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting || totalQuantity === 0}
              className="rf-button-primary"
            >
              <RotateCcw size={16} />
              {submitting
                ? "Saving..."
                : isAdmin
                  ? "Approve return"
                  : "Request return"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
