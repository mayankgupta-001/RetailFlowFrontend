import {
  useEffect,
  useState,
} from "react";

import {
  MessageCircle,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

import type {
  SaleResponse,
  SaleReturnResponse,
  StoreSettings,
} from "../types";

import {
  getStoreSettings,
  lookupSales,
} from "../api";

import {
  openReceiptWindow,
} from "../utils/receipt";

import {
  getPaymentBreakdown,
} from "../utils/payments";

import {
  hasReturnableItems,
  netSaleTax,
  netSaleTotal,
} from "../utils/returns";

import PageHeader from "../components/PageHeader";
import ReturnModal from "../components/ReturnModal";
import WhatsAppReceipt from "../components/WhatsAppReceipt";

import {
  useToast,
} from "../contexts/ToastContext";

export default function InvoicesPage() {
  const [query, setQuery] =
    useState("");

  const [sales, setSales] =
    useState<SaleResponse[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  // Shop identity for the printed receipt. Non-critical: the receipt
  // falls back to the app name if this request fails.
  const [store, setStore] =
    useState<StoreSettings | null>(null);

  // Invoice whose WhatsApp number is being entered, if any.
  const [whatsappSale, setWhatsappSale] =
    useState<SaleResponse | null>(null);

  // Invoice whose return form is open, if any.
  const [returnSale, setReturnSale] =
    useState<SaleResponse | null>(null);

  // Bumped after a return so the list shows the new counters.
  const [reloadKey, setReloadKey] =
    useState(0);

  const { showToast } =
    useToast();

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

  // Lock background scrolling while the WhatsApp dialog is open.
  useEffect(() => {
    if (!whatsappSale) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [whatsappSale]);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(
      async () => {
        setLoading(true);
        setError(null);

        try {
          const data =
            await lookupSales(
              query.trim()
            );

          if (!cancelled) {
            setSales(data);
          }
        } catch (err) {
          if (!cancelled) {
            setError(
              err instanceof Error
                ? err.message
                : "Failed to load invoices"
            );
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      },
      300
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, reloadKey]);

  function handlePrint(
    sale: SaleResponse
  ) {
    if (
      !openReceiptWindow(
        sale,
        { duplicate: true, store }
      )
    ) {
      showToast(
        "Pop-up blocked. Allow pop-ups to print receipts.",
        "error"
      );
    }
  }

  function handleReturnCreated(
    saleReturn: SaleReturnResponse
  ) {
    showToast(
      saleReturn.status === "APPROVED"
        ? `Return ${saleReturn.returnNumber} approved`
        : `Return ${saleReturn.returnNumber} sent for approval`,
      "success"
    );

    setReloadKey((key) => key + 1);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Receipt}
        eyebrow="Sales"
        title="Invoices"
        subtitle="Search previous transactions, print receipts, or resend them on WhatsApp."
      />

      {/* Search */}
      <div className="rf-card p-5">
        <label className="rf-label">Find an invoice</label>

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/45"
          />

          <input
            value={query}
            onChange={(e) =>
              setQuery(e.target.value)
            }
            placeholder="Type part of the invoice number..."
            className="rf-input pl-10 font-mono"
            autoFocus
          />
        </div>

        <p className="mt-2 text-xs text-ink/45">
          Shows the 20 most recent matching
          invoices.
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="rf-card divide-y divide-ink/[0.07]">
          {[1, 2, 3, 4].map(
            (item) => (
              <div
                key={item}
                className="animate-pulse p-5"
              >
                <div className="h-4 w-48 rounded bg-ink/10" />

                <div className="mt-2 h-3 w-32 rounded bg-ink/10" />

                <div className="mt-2 h-3 w-40 rounded bg-ink/10" />
              </div>
            )
          )}
        </div>
      )}

      {!loading && !error && (
        <div className="rf-card overflow-hidden">
          {sales.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-ink/[0.05] text-ink/45">
                <Receipt size={25} />
              </div>

              <h3 className="mt-4 font-semibold text-ink/90">
                No invoices found
              </h3>

              <p className="mt-1 text-sm text-ink/55">
                Try searching for another
                invoice number.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-ink/10 bg-paper">
                  <tr>
                    <th className="rf-th px-4">
                      Invoice
                    </th>

                    <th className="rf-th px-4">
                      Items
                    </th>

                    <th className="rf-th px-4">
                      Payment
                    </th>

                    <th className="rf-th px-4">
                      Date
                    </th>

                    <th className="rf-th px-4 text-right">
                      GST
                    </th>

                    <th className="rf-th px-4 text-right">
                      Total
                    </th>

                    <th className="rf-th px-4 text-right">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-ink/[0.07]">
                  {sales.map(
                    (sale) => {
                      const paymentLines =
                        getPaymentBreakdown(sale);

                      return (
                      <tr
                        key={sale.id}
                        className={`transition hover:bg-paper ${
                          sale.voided
                            ? "opacity-50"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div>
                            <p className="font-mono text-xs font-semibold text-ink/80">
                              {
                                sale.invoiceNumber
                              }
                            </p>

                            {sale.voided && (
                              <span className="mt-1 inline-flex rounded-full bg-red-600/10 px-2 py-1 text-[10px] font-bold text-red-600">
                                VOIDED
                              </span>
                            )}

                            {(sale.returnedTotal ?? 0) > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-amber-400/15 px-2 py-1 text-[10px] font-bold text-amber-700">
                                RETURNED ₹
                                {sale.returnedTotal.toFixed(2)}
                              </span>
                            )}

                            {(sale.pendingReturnTotal ?? 0) > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-sky-700/10 px-2 py-1 text-[10px] font-bold text-sky-700">
                                RETURN PENDING
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="max-w-[240px] px-4 py-3.5">
                          <p
                            className="truncate text-sm text-ink/80"
                            title={sale.items
                              .map(
                                (item) =>
                                  `${item.productName} × ${item.quantity}`
                              )
                              .join(", ")}
                          >
                            {sale.items
                              .map(
                                (
                                  item
                                ) =>
                                  `${item.productName} × ${item.quantity}`
                              )
                              .join(
                                ", "
                              )}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {paymentLines.length === 0 ? (
                            <span className="text-xs text-ink/45">
                              No payment
                            </span>
                          ) : paymentLines.length === 1 ? (
                            <span className="inline-flex rounded-full bg-indigo-700/10 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                              {paymentLines[0].label}
                            </span>
                          ) : (
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex rounded-full bg-indigo-700/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                                Split
                              </span>

                              {paymentLines.map(
                                (line) => (
                                  <span
                                    key={line.method}
                                    className="whitespace-nowrap text-[11px] font-medium text-ink/55"
                                  >
                                    {line.label} ₹
                                    {line.amount.toFixed(
                                      2
                                    )}
                                  </span>
                                )
                              )}
                            </div>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-ink/55">
                          <span className="block text-ink/70">
                            {new Date(sale.createdAt).toLocaleDateString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              }
                            )}
                          </span>

                          <span className="mt-0.5 block font-mono text-[10px] text-ink/45">
                            {new Date(sale.createdAt).toLocaleTimeString(
                              "en-IN",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right text-xs text-ink/55">
                          {sale.taxAmount != null
                            ? `₹${netSaleTax(sale).toFixed(2)}`
                            : "—"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-ink">
                          {netSaleTotal(sale) <
                          sale.total ? (
                            <span className="flex flex-col items-end">
                              <span>
                                ₹
                                {netSaleTotal(
                                  sale
                                ).toFixed(2)}
                              </span>

                              <span className="text-[10px] font-normal text-ink/45 line-through">
                                ₹
                                {sale.total.toFixed(
                                  2
                                )}
                              </span>
                            </span>
                          ) : (
                            <>₹{sale.total.toFixed(2)}</>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setReturnSale(
                                  sale
                                )
                              }
                              disabled={
                                sale.voided ||
                                !hasReturnableItems(
                                  sale
                                )
                              }
                              aria-label={`Return items from ${sale.invoiceNumber}`}
                              className="rf-button-secondary px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <RotateCcw
                                size={15}
                              />

                              <span className="hidden sm:inline">
                                Return
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handlePrint(
                                  sale
                                )
                              }
                              className="rf-button-secondary px-3 py-2"
                            >
                              <Printer
                                size={15}
                              />

                              <span className="hidden sm:inline">
                                Print
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setWhatsappSale(
                                  sale
                                )
                              }
                              aria-label={`Send ${sale.invoiceNumber} on WhatsApp`}
                              className="rf-button-secondary px-3 py-2"
                            >
                              <MessageCircle
                                size={15}
                              />

                              <span className="hidden sm:inline">
                                WhatsApp
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {whatsappSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Send receipt on WhatsApp"
          onClick={() =>
            setWhatsappSale(null)
          }
        >
          <div
            onClick={(event) =>
              event.stopPropagation()
            }
            className="w-full max-w-md rounded-xl border border-ink/15 bg-paper-light shadow-[6px_6px_0_0_rgba(22,23,19,0.12)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-ink/[0.07] px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-ink">
                  Send receipt on WhatsApp
                </h3>

                <p className="mt-0.5 font-mono text-xs text-ink/45">
                  {whatsappSale.invoiceNumber} ·
                  ₹
                  {whatsappSale.total.toFixed(
                    2
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setWhatsappSale(null)
                }
                className="rf-icon-button -mr-2"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-6 py-5">
              <WhatsAppReceipt
                sale={whatsappSale}
                store={store}
                autoFocus
                onClose={() => setWhatsappSale(null)}
                onSent={() => {
                  setWhatsappSale(null);
                  showToast(
                    "WhatsApp opened — press Send in the chat.",
                    "success"
                  );
                }}
              />
            </div>
          </div>
        </div>
      )}

      <ReturnModal
        key={returnSale?.id ?? "none"}
        sale={returnSale}
        onClose={() => setReturnSale(null)}
        onCreated={handleReturnCreated}
      />
    </div>
  );
}