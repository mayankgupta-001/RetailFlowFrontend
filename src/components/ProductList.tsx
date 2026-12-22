import { PackageOpen, Pencil, Printer, ShoppingCart, Trash2 } from "lucide-react";

import type { Product } from "../types";
import { formatTaxRate } from "../utils/tax";
import { useAuth } from "../contexts/AuthContext";
import EmptyState from "./EmptyState";

const BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

interface ProductListProps {
  products: Product[];
  onDelete: (id: number) => void;
  onAddToCart: (product: Product) => void;
  onEdit: (product: Product) => void;
}

export default function ProductList({
  products,
  onDelete,
  onAddToCart,
  onEdit,
}: ProductListProps) {
  const { isAdmin } = useAuth();

  if (products.length === 0) {
    return (
      <EmptyState
        icon={PackageOpen}
        title="No products found"
        message="Try a different search term or category, or add a product to get started."
      />
    );
  }

  function handlePrint(productId: number) {
    const url = `${BASE_URL}/api/products/${productId}/barcode-image`;
    const printWindow = window.open(url, "_blank");
    printWindow?.addEventListener("load", () => printWindow.print());
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {products.map((product) => {
        const outOfStock = product.stock === 0;
        const lowStock = !outOfStock && product.stock <= product.minStock;

        return (
          <article
            key={product.id}
            className="rf-card flex flex-col p-5 transition hover:border-ink/20"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate font-semibold text-ink">
                  {product.name}
                </h3>

                <p className="mt-0.5 truncate text-xs text-ink/45">
                  {product.category ?? "Uncategorized"}
                </p>
              </div>

              {outOfStock ? (
                <span className="rf-badge-danger shrink-0">Out of stock</span>
              ) : (
                lowStock && (
                  <span className="rf-badge-warning shrink-0">Low stock</span>
                )
              )}
            </div>

            <div className="mt-4 rounded-lg border border-dashed border-ink/15 bg-paper-light p-3">
              <img
                src={`${BASE_URL}/api/products/${product.id}/barcode-image`}
                alt={`Barcode ${product.barcode}`}
                loading="lazy"
                className="h-auto w-full rounded-sm"
              />
            </div>

            <p className="mt-2 truncate text-center font-mono text-[11px] tracking-wide text-ink/45">
              {product.barcode}
            </p>

            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-[19px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
                ₹{product.sellingPrice.toFixed(2)}
              </span>

              <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-ink/45">
                incl. GST
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="rf-badge-neutral">
                Selling GST {formatTaxRate(product.taxRate)}%
              </span>

              {isAdmin && (
                <span className="rf-badge-neutral">
                  Purchase GST {formatTaxRate(product.purchaseTaxRate)}%
                </span>
              )}
            </div>

            {isAdmin && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/55">
                <span>
                  {product.costPrice != null
                    ? `Cost incl. GST ₹${product.costPrice.toFixed(2)}`
                    : "No cost price set"}
                </span>

                <span
                  className={
                    product.itcEligible
                      ? "font-medium text-emerald-700"
                      : "text-ink/45"
                  }
                >
                  {product.itcEligible ? "ITC eligible" : "ITC not eligible"}
                </span>
              </div>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/55">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    outOfStock
                      ? "bg-red-600"
                      : lowStock
                        ? "bg-ochre"
                        : "bg-emerald-600"
                  }`}
                />
                {product.stock} in stock
              </span>

              {product.hsnCode && (
                <span className="font-mono text-ink/45">
                  HSN {product.hsnCode}
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center gap-1.5 border-t border-ink/[0.07] pt-4">
              <button
                type="button"
                onClick={() => onAddToCart(product)}
                disabled={outOfStock}
                className="rf-button-primary flex-1 px-3 py-2 text-xs"
              >
                <ShoppingCart size={15} />
                Add to cart
              </button>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(product)}
                    className="rf-icon-button"
                    title="Edit product"
                    aria-label={`Edit ${product.name}`}
                  >
                    <Pencil size={16} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => handlePrint(product.id)}
                className="rf-icon-button"
                title="Print barcode"
                aria-label={`Print barcode for ${product.name}`}
              >
                <Printer size={16} />
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onDelete(product.id)}
                  className="rf-icon-button hover:bg-red-600/10 hover:text-red-600"
                  title="Delete product"
                  aria-label={`Delete ${product.name}`}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
