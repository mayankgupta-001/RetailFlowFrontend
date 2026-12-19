import { useEffect, useMemo, useState } from "react";

import { Barcode, Search, X } from "lucide-react";

import type { Product } from "../types";
import { openBarcodeLabelSheet } from "../utils/barcodeLabels";

interface BarcodeLabelModalProps {
  products: Product[];
  onClose: () => void;
}

const MAX_COPIES = 50;

/**
 * Lets the cashier pick products and copies, then prints a label sheet.
 *
 * Only the chosen products are rendered, so a catalogue of hundreds of
 * items does not produce an accidental 50-page print job.
 */
export default function BarcodeLabelModal({
  products,
  onClose,
}: BarcodeLabelModalProps) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<number>>(
    () => new Set()
  );
  const [copies, setCopies] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    if (!needle) return products;

    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(needle) ||
        product.barcode.toLowerCase().includes(needle) ||
        (product.category ?? "").toLowerCase().includes(needle)
    );
  }, [products, query]);

  useEffect(() => {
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
  }, [onClose]);

  function toggle(productId: number) {
    setError(null);
    setSelected((current) => {
      const next = new Set(current);

      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }

      return next;
    });
  }

  function selectVisible() {
    setError(null);
    setSelected((current) => {
      const next = new Set(current);
      filtered.forEach((product) => next.add(product.id));
      return next;
    });
  }

  function handlePrint() {
    const chosen = products.filter((product) =>
      selected.has(product.id)
    );

    if (chosen.length === 0) {
      setError("Select at least one product to print.");
      return;
    }

    if (!openBarcodeLabelSheet(chosen, { copies })) {
      setError(
        "Couldn't open the print window. Allow pop-ups for this site and try again."
      );
      return;
    }

    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Print barcode labels"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-ink/15 bg-paper-light shadow-[6px_6px_0_0_rgba(22,23,19,0.12)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink/[0.07] px-6 py-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-700/10 text-indigo-800">
              <Barcode size={18} />
            </span>

            <div>
              <h3 className="text-base font-semibold text-ink">
                Print barcode labels
              </h3>

              <p className="mt-0.5 text-xs text-ink/55">
                Choose products and how many copies of each label you
                need.
              </p>
            </div>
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

        <div className="flex flex-wrap items-center gap-2 border-b border-ink/[0.07] px-6 py-3">
          <div className="relative min-w-0 flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/45"
            />

            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products"
              aria-label="Search products for labels"
              autoFocus
              className="rf-input pl-9"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink/70">
            Copies
            <input
              type="number"
              min={1}
              max={MAX_COPIES}
              value={copies}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCopies(
                  Number.isFinite(next)
                    ? Math.min(
                        Math.max(Math.round(next), 1),
                        MAX_COPIES
                      )
                    : 1
                );
              }}
              className="rf-input w-20 py-1.5 text-center"
              aria-label="Copies per product"
            />
          </label>

          <button
            type="button"
            onClick={selectVisible}
            className="rf-button-secondary px-3 py-2 text-xs"
          >
            Select all
          </button>

          <button
            type="button"
            onClick={() => {
              setSelected(new Set());
              setError(null);
            }}
            className="rf-button-secondary px-3 py-2 text-xs"
          >
            Clear
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-ink/55">
              No products match that search.
            </p>
          ) : (
            <ul className="space-y-1">
              {filtered.map((product) => {
                const checked = selected.has(product.id);

                return (
                  <li key={product.id}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition ${
                        checked
                          ? "bg-indigo-700/10"
                          : "hover:bg-paper"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(product.id)}
                        className="h-4 w-4 accent-indigo-700"
                      />

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink/90">
                          {product.name}
                        </span>

                        <span className="block truncate font-mono text-[11px] text-ink/45">
                          {product.barcode}
                          {product.category
                            ? ` · ${product.category}`
                            : ""}
                        </span>
                      </span>

                      <span className="shrink-0 text-sm font-semibold tabular-nums text-ink/80">
                        ₹{product.sellingPrice.toFixed(2)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-ink/[0.07] px-6 py-4">
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-lg bg-red-600/10 p-2 text-xs text-red-600"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-ink/55">
              {selected.size} product
              {selected.size === 1 ? "" : "s"} selected ·{" "}
              {selected.size * copies} label
              {selected.size * copies === 1 ? "" : "s"}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rf-button-secondary"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="rf-button-primary"
              >
                <Barcode size={16} />
                Print labels
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
