import { useState } from "react";
import { Plus } from "lucide-react";
import type { CreateProductRequest } from "../types";

interface AddProductFormProps {
  onSubmit: (
    request: CreateProductRequest
  ) => Promise<void>;
}

const emptyForm: CreateProductRequest = {
  name: "",
  barcode: "",
  sellingPrice: 0,
  costPrice: undefined,
  stock: 0,
  minStock: 0,
  category: "",
  taxRate: 0,
  purchaseTaxRate: 0,
  itcEligible: false,
  hsnCode: "",
};

export default function AddProductForm({
  onSubmit,
}: AddProductFormProps) {
  const [form, setForm] =
    useState<CreateProductRequest>(
      emptyForm
    );

  const [submitting, setSubmitting] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  async function handleSubmit(
    e: React.FormEvent
  ) {
    e.preventDefault();

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit(form);

      setForm(emptyForm);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to add product"
      );
    } finally {
      setSubmitting(false);
    }
  }

  function updateForm(
    values: Partial<CreateProductRequest>
  ) {
    setForm((current) => ({
      ...current,
      ...values,
    }));
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6"
    >
      {error && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label className="rf-label">
            Product name
          </label>

          <input
            required
            placeholder="e.g. Wireless Mouse"
            value={form.name}
            onChange={(e) =>
              updateForm({
                name: e.target.value,
              })
            }
            className="rf-input"
          />
        </div>

        <div>
          <label className="rf-label">
            Category
          </label>

          <input
            placeholder="e.g. Electronics"
            value={form.category}
            onChange={(e) =>
              updateForm({
                category: e.target.value,
              })
            }
            className="rf-input"
          />
        </div>

        <div>
          <label className="rf-label">
            Barcode
          </label>

          <input
            placeholder="Leave blank to auto-generate"
            value={form.barcode}
            onChange={(e) =>
              updateForm({
                barcode: e.target.value,
              })
            }
            className="rf-input font-mono"
          />
        </div>

        <div>
          <label className="rf-label">
            Selling price (incl. GST)
          </label>

          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink/45">
              ₹
            </span>

            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={
                form.sellingPrice || ""
              }
              onChange={(e) =>
                updateForm({
                  sellingPrice:
                    parseFloat(
                      e.target.value
                    ) || 0,
                })
              }
              className="rf-input pl-8"
            />
          </div>

          <p className="rf-hint">
            MRP — GST is included in this amount; the customer pays this.
          </p>
        </div>

        <div>
          <label className="rf-label">
            Cost price (incl. GST)
          </label>

          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink/45">
              ₹
            </span>

            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Optional"
              value={
                form.costPrice ?? ""
              }
              onChange={(e) =>
                updateForm({
                  costPrice: e.target.value
                    ? parseFloat(
                        e.target.value
                      )
                    : undefined,
                })
              }
              className="rf-input pl-8"
            />
          </div>

          <p className="rf-hint">
            Supplier price including purchase GST.
          </p>
        </div>

        <div>
          <label className="rf-label">
            Stock quantity
          </label>

          <input
            required
            type="number"
            min="0"
            placeholder="0"
            value={form.stock || ""}
            onChange={(e) =>
              updateForm({
                stock:
                  parseInt(
                    e.target.value
                  ) || 0,
              })
            }
            className="rf-input"
          />
        </div>

        <div>
          <label className="rf-label">
            Low stock threshold
          </label>

          <input
            required
            type="number"
            min="0"
            placeholder="e.g. 10"
            value={
              form.minStock || ""
            }
            onChange={(e) =>
              updateForm({
                minStock:
                  parseInt(
                    e.target.value
                  ) || 0,
              })
            }
            className="rf-input"
          />
        </div>
        <div>
          <label className="rf-label">
            Selling GST rate (%)
          </label>

          <input
            type="number"
            step="0.01"
            min="0"
            max="100"
            placeholder="0"
            value={form.taxRate ?? 0}
            onChange={(e) =>
              updateForm({
                taxRate:
                  parseFloat(e.target.value) || 0,
              })
            }
            className="rf-input"
          />

          <p className="rf-hint">
            GST included in the selling price. Common slabs: 0, 5, 12, 18, 28.
          </p>
        </div>

        <div>
          <label className="rf-label">
            Purchase GST rate (%)
          </label>

          <input
            type="number"
            step="0.01"
            min="0"
            max="100"
            placeholder="0"
            value={form.purchaseTaxRate ?? 0}
            onChange={(e) =>
              updateForm({
                purchaseTaxRate:
                  parseFloat(e.target.value) || 0,
              })
            }
            className="rf-input"
          />

          <p className="rf-hint">
            GST included in the cost price; may differ from selling GST.
          </p>
        </div>

        <div>
          <label className="rf-label">
            HSN code
          </label>

          <input
            maxLength={8}
            placeholder="Optional, e.g. 1001"
            value={form.hsnCode ?? ""}
            onChange={(e) =>
              updateForm({
                hsnCode: e.target.value.replace(
                  /\s/g,
                  ""
                ),
              })
            }
            className="rf-input font-mono"
          />
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-ink/10 p-3 md:col-span-2">
          <input
            type="checkbox"
            checked={form.itcEligible ?? false}
            onChange={(e) =>
              updateForm({
                itcEligible: e.target.checked,
              })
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
      </div>

      <div className="flex justify-end border-t border-ink/10 pt-5">
        <button
          type="submit"
          disabled={submitting}
          className="rf-button-primary"
        >
          <Plus size={17} />

          {submitting
            ? "Adding..."
            : "Add product"}
        </button>
      </div>
    </form>
  );
}