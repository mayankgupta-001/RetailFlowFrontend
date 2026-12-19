import { useState } from "react";
import { Barcode, Package, Plus, X } from "lucide-react";

import type { CreateProductRequest, Product } from "../types";
import AddProductForm from "../components/AddProductForm";
import BarcodeLabelModal from "../components/BarcodeLabelModal";
import ProductList from "../components/ProductList";
import ProductSearchBar from "../components/ProductSearchBar";
import LowStockBanner from "../components/LowStockBanner";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";

interface ProductsPageProps {
  products: Product[];
  loading: boolean;
  error: string | null;
  onAddProduct: (request: CreateProductRequest) => Promise<void>;
  onDeleteProduct: (id: number) => void;
  onEditProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export default function ProductsPage({
  products,
  loading,
  error,
  onAddProduct,
  onDeleteProduct,
  onEditProduct,
  onAddToCart,
}: ProductsPageProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [showAddForm, setShowAddForm] = useState(false);
  const [showLabelSheet, setShowLabelSheet] = useState(false);
  const { isAdmin } = useAuth();

  const categories = [
    "All",
    ...Array.from(
      new Set(products.map((p) => p.category?.trim() || "Uncategorized"))
    ).sort(),
  ];

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.category ?? "").toLowerCase().includes(searchQuery.toLowerCase());

    if (searchQuery) return matchesSearch;

    const productCategory = p.category?.trim() || "Uncategorized";
    return selectedCategory === "All" || productCategory === selectedCategory;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Package}
        eyebrow="Catalogue"
        title="Products"
        subtitle={
          products.length === 0
            ? "Your catalogue is empty."
            : `${products.length} product${
                products.length === 1 ? "" : "s"
              } in your catalogue.`
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowLabelSheet(true)}
              disabled={products.length === 0}
              className="rf-button-secondary"
            >
              <Barcode size={16} />
              Print labels
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAddForm((open) => !open)}
                className={
                  showAddForm ? "rf-button-secondary" : "rf-button-primary"
                }
              >
                {showAddForm ? (
                  <>
                    <X size={16} />
                    Close
                  </>
                ) : (
                  <>
                    <Plus size={16} />
                    Add product
                  </>
                )}
              </button>
            )}
          </>
        }
      />

      {/* Only admins can create products; the panel stays collapsed so
          the catalogue is not pushed below the fold. */}
      {isAdmin && showAddForm && (
        <section className="rf-card">
          <div className="rf-card-header">
            <div>
              <h2 className="rf-section-title">New product</h2>

              <p className="rf-section-subtitle">
                Selling price includes GST — that is what the customer pays.
              </p>
            </div>
          </div>

          <div className="p-5">
            <AddProductForm
              onSubmit={async (request) => {
                await onAddProduct(request);
                setShowAddForm(false);
              }}
            />
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="rf-card animate-pulse space-y-4 p-5">
              <div className="h-4 w-32 rounded bg-ink/10" />
              <div className="h-16 w-full rounded-xl bg-ink/[0.05]" />
              <div className="h-4 w-24 rounded bg-ink/10" />
              <div className="h-9 w-full rounded-xl bg-ink/[0.05]" />
            </div>
          ))}
        </div>
      ) : (
        !error && (
          <>
            <LowStockBanner products={products} />

            <div className="rf-card space-y-3 p-4">
              <ProductSearchBar value={searchQuery} onChange={setSearchQuery} />

              {categories.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rf-chip ${
                        selectedCategory === cat ? "rf-chip-active" : ""
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <p className="font-label text-[10px] uppercase tracking-[0.1em] text-ink/45">
                Showing {filteredProducts.length} of {products.length}
              </p>
            </div>

            <ProductList
              products={filteredProducts}
              onDelete={onDeleteProduct}
              onAddToCart={onAddToCart}
              onEdit={onEditProduct}
            />
          </>
        )
      )}

      {showLabelSheet && (
        <BarcodeLabelModal
          products={products}
          onClose={() => setShowLabelSheet(false)}
        />
      )}
    </div>
  );
}
