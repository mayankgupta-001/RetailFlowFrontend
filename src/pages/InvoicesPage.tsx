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
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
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

        <p className="mt-2 text-xs text-slate-400">
          Shows the 20 most recent matching
          invoices.
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="rf-card divide-y divide-slate-100">
          {[1, 2, 3, 4].map(
            (item) => (
              <div
                key={item}
                className="animate-pulse p-5"
              >
                <div className="h-4 w-48 rounded bg-slate-200" />

                <div className="mt-2 h-3 w-32 rounded bg-slate-200" />

                <div className="mt-2 h-3 w-40 rounded bg-slate-200" />
              </div>
            )
          )}
        </div>
      )}

      {!loading && !error && (
        <div className="rf-card overflow-hidden">
          {sales.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Receipt size={25} />
              </div>

              <h3 className="mt-4 font-semibold text-slate-800">
                No invoices found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Try searching for another
                invoice number.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="rf-th">
                      Invoice
                    </th>

                    <th className="rf-th">
                      Items
                    </th>

                    <th className="rf-th">
                      Payment
                    </th>

                    <th className="rf-th">
                      Date
                    </th>

                    <th className="rf-th text-right">
                      GST
                    </th>

                    <th className="rf-th text-right">
                      Total
                    </th>

                    <th className="rf-th text-right">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {sales.map(
                    (sale) => (
                      <tr
                        key={sale.id}
                        className={`transition hover:bg-slate-50 ${
                          sale.voided
                            ? "opacity-50"
                            : ""
                        }`}
                      >
                        <td className="px-5 py-4">
                          <div>
                            <p className="font-mono text-xs font-semibold text-slate-700">
                              {
                                sale.invoiceNumber
                              }
                            </p>

                            {sale.voided && (
                              <span className="mt-1 inline-flex rounded-full bg-red-50 px-2 py-1 text-[10px] font-bold text-red-600">
                                VOIDED
                              </span>
                            )}

                            {(sale.returnedTotal ?? 0) > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
                                RETURNED ₹
                                {sale.returnedTotal.toFixed(2)}
                              </span>
                            )}

                            {(sale.pendingReturnTotal ?? 0) > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-sky-50 px-2 py-1 text-[10px] font-bold text-sky-700">
                                RETURN PENDING
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="max-w-xs px-5 py-4">
                          <p className="truncate text-sm text-slate-700">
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

                        <td className="px-5 py-4">
                          <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                            {
                              sale.paymentMethod
                            }
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                          {new Date(
                            sale.createdAt
                          ).toLocaleString()}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right text-xs text-slate-500">
                          {sale.taxAmount != null
                            ? `₹${netSaleTax(sale).toFixed(2)}`
                            : "—"}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-slate-900">
                          {netSaleTotal(sale) <
                          sale.total ? (
                            <span className="flex flex-col items-end">
                              <span>
                                ₹
                                {netSaleTotal(
                                  sale
                                ).toFixed(2)}
                              </span>

                              <span className="text-[10px] font-normal text-slate-400 line-through">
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

                        <td className="px-5 py-4 text-right">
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
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {whatsappSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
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
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Send receipt on WhatsApp
                </h3>

                <p className="mt-0.5 font-mono text-xs text-slate-400">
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