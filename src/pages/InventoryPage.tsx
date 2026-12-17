import {
  useEffect,
  useState,
} from "react";

import {
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCcw,
  History,
  TriangleAlert,
} from "lucide-react";

import type {
  InventoryLogResponse,
  InventoryTransactionType,
  Product,
} from "../types";

import {
  adjustStock,
  getInventoryLogs,
} from "../api";

import {
  useToast,
} from "../contexts/ToastContext";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import Pagination from "../components/Pagination";

const LOG_PAGE_SIZE = 20;

interface InventoryPageProps {
  products: Product[];
  onStockChanged: () => void;
}

export default function InventoryPage({
  products,
  onStockChanged,
}: InventoryPageProps) {
  const [
    selectedProductId,
    setSelectedProductId,
  ] = useState<number | null>(
    products[0]?.id ?? null
  );

  const [logs, setLogs] =
    useState<InventoryLogResponse[]>(
      []
    );

  const [logPage, setLogPage] =
    useState(0);

  const [
    logTotalPages,
    setLogTotalPages,
  ] = useState(0);

  const [
    logTotalElements,
    setLogTotalElements,
  ] = useState(0);

  const [
    logsReloadKey,
    setLogsReloadKey,
  ] = useState(0);

  const [
    loadingLogs,
    setLoadingLogs,
  ] = useState(false);

  const [type, setType] =
    useState<InventoryTransactionType>(
      "STOCK_IN"
    );

  const [quantity, setQuantity] =
    useState<number>(0);

  const [reason, setReason] =
    useState("");

  const [submitting, setSubmitting] =
    useState(false);

  const { showToast } =
    useToast();

  const selectedProduct =
    products.find(
      (product) =>
        product.id ===
        selectedProductId
    );

  useEffect(() => {
    if (selectedProductId === null) {
      return;
    }

    let cancelled = false;

    const timer = setTimeout(() => {
      setLoadingLogs(true);

      getInventoryLogs(selectedProductId, {
        page: logPage,
        size: LOG_PAGE_SIZE,
      })
        .then((data) => {
          if (cancelled) return;

          // An adjustment can leave a page empty; step back instead.
          if (
            data.content.length === 0 &&
            data.totalPages > 0 &&
            logPage >= data.totalPages
          ) {
            setLogPage(data.totalPages - 1);
            return;
          }

          setLogs(data.content);
          setLogTotalPages(data.totalPages);
          setLogTotalElements(data.totalElements);
        })
        .catch((err) => {
          if (!cancelled) {
            showToast(
              err instanceof Error
                ? err.message
                : "Failed to load inventory logs",
              "error"
            );
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingLogs(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProductId, logPage, logsReloadKey]);

  useEffect(() => {
    if (
      selectedProductId === null &&
      products.length > 0
    ) {
      setSelectedProductId(
        products[0].id
      );
    }
  }, [products]);

  async function handleSubmit(
    e: React.FormEvent
  ) {
    e.preventDefault();

    if (
      selectedProductId === null ||
      quantity <= 0
    ) {
      return;
    }

    setSubmitting(true);

    try {
      await adjustStock({
        productId:
          selectedProductId,
        type,
        quantity,
        reason:
          reason || undefined,
      });

      showToast(
        "Stock updated successfully",
        "success"
      );

      setQuantity(0);
      setReason("");

      // Show the newest entry first after an adjustment.
      setLogPage(0);
      setLogsReloadKey((key) => key + 1);

      onStockChanged();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Failed to adjust stock",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  }

  const totalProducts =
    products.length;

  const lowStockCount =
    products.filter(
      (product) =>
        product.stock <=
        product.minStock
    ).length;

  const outOfStockCount =
    products.filter(
      (product) =>
        product.stock === 0
    ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Boxes}
        eyebrow="Stock management"
        title="Inventory"
        subtitle="Track stock levels and manage inventory adjustments."
      />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rf-stat">
          <p className="rf-stat-label">Total products</p>

          <p className="rf-stat-value">{totalProducts}</p>

          <p className="rf-stat-note">Products in catalogue</p>
        </div>

        <div className="rf-stat">
          <p className="rf-stat-label">Low stock</p>

          <p className="rf-stat-value text-amber-600">{lowStockCount}</p>

          <p className="rf-stat-note">Need attention</p>
        </div>

        <div className="rf-stat">
          <p className="rf-stat-label">Out of stock</p>

          <p className="rf-stat-value text-red-600">{outOfStockCount}</p>

          <p className="rf-stat-note">Currently unavailable</p>
        </div>
      </div>

      {/* Product selector */}
      <div className="rf-card p-5">
        <label className="rf-label">Select product</label>

        <select
          value={
            selectedProductId ?? ""
          }
          onChange={(e) => {
            setSelectedProductId(
              parseInt(
                e.target.value
              )
            );
            setLogPage(0);
          }}
          className="rf-input"
        >
          {products.map(
            (product) => (
              <option
                key={product.id}
                value={product.id}
              >
                {product.name} —{" "}
                current stock:{" "}
                {product.stock}
              </option>
            )
          )}
        </select>
      </div>

      {selectedProduct && (
        <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
          {/* Adjustment */}
          <form
            onSubmit={
              handleSubmit
            }
            className="rf-card p-5"
          >
            <div className="mb-6">
              <h2 className="rf-section-title">Adjust stock</h2>

              <p className="rf-section-subtitle">
                Update the inventory for{" "}
                <span className="font-semibold text-slate-600">
                  {selectedProduct.name}
                </span>
                .
              </p>
            </div>

            <div className="mb-5 rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                Current stock
              </p>

              <p className="mt-1 text-3xl font-bold text-slate-900">
                {
                  selectedProduct.stock
                }
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <label className="rf-label">
                  Adjustment type
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setType(
                        "STOCK_IN"
                      )
                    }
                    className={`rounded-xl border px-2 py-3 text-xs font-semibold ${
                      type ===
                      "STOCK_IN"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Stock in
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setType(
                        "STOCK_OUT"
                      )
                    }
                    className={`rounded-xl border px-2 py-3 text-xs font-semibold ${
                      type ===
                      "STOCK_OUT"
                        ? "border-red-500 bg-red-50 text-red-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Stock out
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setType(
                        "ADJUSTMENT"
                      )
                    }
                    className={`rounded-xl border px-2 py-3 text-xs font-semibold ${
                      type ===
                      "ADJUSTMENT"
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Correction
                  </button>
                </div>
              </div>

              <div>
                <label className="rf-label">
                  Quantity
                </label>

                <input
                  type="number"
                  min="1"
                  value={
                    quantity || ""
                  }
                  onChange={(e) =>
                    setQuantity(
                      parseInt(
                        e.target.value
                      ) || 0
                    )
                  }
                  className="rf-input"
                  placeholder="Enter quantity"
                />
              </div>

              <div>
                <label className="rf-label">
                  Reason
                </label>

                <input
                  value={reason}
                  onChange={(e) =>
                    setReason(
                      e.target.value
                    )
                  }
                  placeholder="e.g. New shipment"
                  className="rf-input"
                />
              </div>

              <button
                type="submit"
                disabled={
                  submitting ||
                  quantity <= 0
                }
                className="rf-button-primary w-full"
              >
                {submitting
                  ? "Saving..."
                  : "Apply adjustment"}
              </button>
            </div>
          </form>

          {/* History */}
          <div className="rf-card overflow-hidden">
            <div className="rf-card-header">
              <div>
                <h2 className="rf-section-title">Inventory history</h2>

                <p className="rf-section-subtitle">
                  Recent changes for this product.
                </p>
              </div>

              <RefreshCcw
                size={18}
                className="text-slate-400"
              />
            </div>

            {loadingLogs ? (
              <div className="space-y-3 p-5">
                {[1, 2, 3].map(
                  (item) => (
                    <div
                      key={item}
                      className="animate-pulse rounded-xl bg-slate-100 p-5"
                    >
                      <div className="h-4 w-32 rounded bg-slate-200" />

                      <div className="mt-2 h-3 w-48 rounded bg-slate-200" />
                    </div>
                  )
                )}
              </div>
            ) : logs.length === 0 ? (
              <EmptyState
                icon={History}
                title="No stock changes yet"
                message="Adjustments you make here will appear in this history."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {logs.map(
                  (log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-4 p-5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            log.type ===
                            "STOCK_IN"
                              ? "bg-emerald-50 text-emerald-600"
                              : log.type ===
                                "STOCK_OUT"
                              ? "bg-red-50 text-red-600"
                              : log.type ===
                                "DAMAGE"
                              ? "bg-amber-50 text-amber-600"
                              : "bg-indigo-50 text-indigo-600"
                          }`}
                        >
                          {log.type ===
                          "STOCK_IN" ? (
                            <ArrowDownToLine
                              size={17}
                            />
                          ) : log.type ===
                            "STOCK_OUT" ? (
                            <ArrowUpFromLine
                              size={17}
                            />
                          ) : log.type ===
                            "DAMAGE" ? (
                            <TriangleAlert
                              size={17}
                            />
                          ) : (
                            <RefreshCcw
                              size={17}
                            />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800">
                            {
                              log.type
                            }{" "}
                            ·{" "}
                            {
                              log.quantity
                            }
                          </p>

                          <p className="mt-1 truncate text-xs text-slate-500">
                            {new Date(
                              log.createdAt
                            ).toLocaleString()}
                            {log.reason &&
                              ` · ${log.reason}`}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 text-sm font-semibold text-slate-600">
                        {
                          log.previousStock
                        }{" "}
                        →{" "}
                        {
                          log.newStock
                        }
                      </span>
                    </div>
                  )
                )}
              </div>
            )}

            {logTotalElements > 0 && (
              <Pagination
                page={logPage}
                totalPages={logTotalPages}
                totalElements={logTotalElements}
                itemLabel="change"
                loading={loadingLogs}
                onPageChange={setLogPage}
                className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}