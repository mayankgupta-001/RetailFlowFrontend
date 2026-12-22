import { useState } from "react";
import { X } from "lucide-react";
import type { Product, UpdateProductRequest } from "../types";

interface EditProductModalProps {
  product: Product | null;
  onClose: () => void;
  onSave: (id: number, request: UpdateProductRequest) => Promise<void>;
}

export default function EditProductModal({
  product,
  onClose,
  onSave,
}: EditProductModalProps) {
  const [form, setForm] = useState<UpdateProductRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset local form state whenever a different product is opened.
  if (product && form === null) {
    setForm({
      name: product.name,
      sellingPrice: product.sellingPrice,
      costPrice: product.costPrice ?? undefined,
      minStock: product.minStock,
      category: product.category ?? "",
      taxRate: product.taxRate ?? 0,
      purchaseTaxRate: product.purchaseTaxRate ?? 0,
      itcEligible: product.itcEligible ?? false,
      hsnCode: product.hsnCode ?? "",
    });
  }
  if (!product && form !== null) {
    setForm(null);
  }

  if (!product || !form) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSave(product!.id, form!);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update product");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit product"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-ink/15 bg-paper-light shadow-[6px_6px_0_0_rgba(22,23,19,0.12)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink/[0.07] px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-ink">
              Edit product
            </h3>

            <p className="mt-0.5 truncate text-xs text-ink/45">
              {product.name}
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

        <div className="space-y-4 px-6 py-5">
          {error && (
            <p className="rounded-xl border border-red-600/25 bg-red-600/10 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <div>
            <label className="rf-label">Name</label>

            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rf-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="rf-label">Selling price (incl. GST)</label>

              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={form.sellingPrice}
                onChange={(e) =>
                  setForm({ ...form, sellingPrice: parseFloat(e.target.value) })
                }
                className="rf-input tabular-nums"
              />

              <p className="rf-hint">
                GST-inclusive amount the customer pays.
              </p>
            </div>

            <div>
              <label className="rf-label">Cost price (incl. GST)</label>

              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Optional"
                value={form.costPrice ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    costPrice: e.target.value
                      ? parseFloat(e.target.value)
                      : undefined,
                  })
                }
                className="rf-input tabular-nums"
              />

              <p className="rf-hint">
                Supplier price including purchase GST.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="rf-label">Minimum stock</label>

              <input
                required
                type="number"
                min="0"
                value={form.minStock}
                onChange={(e) =>
                  setForm({ ...form, minStock: parseInt(e.target.value) || 0 })
                }
                className="rf-input tabular-nums"
              />

              <p className="rf-hint">Low-stock alert threshold.</p>
            </div>

            <div>
              <label className="rf-label">Category</label>

              <input
                value={form.category ?? ""}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Uncategorized"
                className="rf-input"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="rf-label">Selling GST rate (%)</label>

              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={form.taxRate ?? 0}
                onChange={(e) =>
                  setForm({
                    ...form,
                    taxRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="rf-input tabular-nums"
              />

              <p className="rf-hint">GST included in the selling price.</p>
            </div>

            <div>
              <label className="rf-label">Purchase GST rate (%)</label>

              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={form.purchaseTaxRate ?? 0}
                onChange={(e) =>
                  setForm({
                    ...form,
                    purchaseTaxRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="rf-input tabular-nums"
              />

              <p className="rf-hint">
                GST included in the cost price; independent of selling GST.
              </p>
            </div>
          </div>

          <div>
            <label className="rf-label">HSN code</label>

            <input
              maxLength={8}
              placeholder="Optional"
              value={form.hsnCode ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  hsnCode: e.target.value.replace(/\s/g, ""),
                })
              }
              className="rf-input font-mono"
            />
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-ink/10 p-3">
            <input
              type="checkbox"
              checked={form.itcEligible ?? false}
              onChange={(e) =>
                setForm({ ...form, itcEligible: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-ink/20 accent-indigo-700"
            />

            <span>
              <span className="block text-sm font-medium text-ink/90">
                Input tax credit (ITC) eligible
              </span>

              <span className="mt-0.5 block text-xs text-ink/55">
                When eligible, purchase GST is recoverable and cost of goods
                sold uses the GST-exclusive cost. Otherwise the full
                GST-inclusive cost is used.
              </span>
            </span>
          </label>

          <p className="rounded-xl bg-paper p-3 text-xs leading-relaxed text-ink/55">
            Barcode and current stock can't be changed here — the barcode is
            fixed at creation, and stock only moves through sales or inventory
            adjustments.
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-ink/[0.07] bg-paper/60 px-6 py-4">
          <button type="button" onClick={onClose} className="rf-button-secondary">
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="rf-button-primary"
          >
            {submitting ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
