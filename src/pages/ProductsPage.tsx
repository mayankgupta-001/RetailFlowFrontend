import { useEffect, useState } from "react";
import { Barcode, Package, Plus, X } from "lucide-react";

import type { CreateProductRequest, PageResponse, Product } from "../types";
import { getProductsPage } from "../api";
import AddProductForm from "../components/AddProductForm";
import BarcodeLabelModal from "../components/BarcodeLabelModal";
import ProductList from "../components/ProductList";
import ProductSearchBar from "../components/ProductSearchBar";
import LowStockBanner from "../components/LowStockBanner";
import PageHeader from "../components/PageHeader";
import Pagination from "../components/Pagination";
import { useAuth } from "../contexts/AuthContext";

const PAGE_SIZE = 12;

interface ProductsPageProps {
  /** Full catalogue, used for category chips, low-stock and labels. */
  products: Product[];
  /** Incremented when the shared catalogue reloads. */
  refreshToken: number;
  loading: boolean;
  error: string | null;
  onAddProduct: (request: CreateProductRequest) => Promise<void>;
  onDeleteProduct: (id: number) => void;
  onEditProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export default function ProductsPage({
  products,
  refreshToken,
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

  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState<PageResponse<Product> | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const trimmedQuery = searchQuery.trim();

  const categories = [
    "All",
    ...Array.from(
      new Set(products.map((p) => p.category?.trim() || "Uncategorized"))
    ).sort(),
  ];

  // Server-side pagination and filtering. Search takes precedence over the
  // category chip, matching the previous client-side behaviour.
  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setPageLoading(true);
      setPageError(null);

      try {
        const data = await getProductsPage({
          query: trimmedQuery || undefined,
          category: trimmedQuery ? undefined : selectedCategory,
          page,
          size: PAGE_SIZE,
        });

        if (cancelled) return;

        // Deleting the last product on a page can leave it empty. Step
        // back one page instead of showing a misleading empty state.
        if (
          data.content.length === 0 &&
          data.totalPages > 0 &&
          page >= data.totalPages
        ) {
          setPage(data.totalPages - 1);
          return;
        }

        setPageData(data);
      } catch (err) {
        if (!cancelled) {
          setPageError(
            err instanceof Error ? err.message : "Failed to load products"
          );
        }
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, selectedCategory, page, refreshToken]);

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    setPage(0);
  }

  function handleCategoryChange(category: string) {
    setSelectedCategory(category);
    setPage(0);
  }

  const visibleProducts = pageData?.content ?? [];
  const totalElements = pageData?.totalElements ?? 0;
  const totalPages = pageData?.totalPages ?? 0;
  const displayError = error ?? pageError;
  const isLoading = loading || pageLoading;

  const firstVisible = page * PAGE_SIZE + 1;
  const lastVisible = Math.min((page + 1) * PAGE_SIZE, totalElements);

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
                Cost price is also GST-inclusive; purchase GST and ITC eligibility
                are recorded separately for margin reporting.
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

      {displayError && (
        <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-4 text-sm text-red-700">
          {displayError}
        </div>
      )}

      {isLoading ? (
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
        !displayError && (
          <>
            <LowStockBanner products={products} />

            <div className="rf-card space-y-3 p-4">
              <ProductSearchBar
                value={searchQuery}
                onChange={handleSearchChange}
              />

              {categories.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
                      className={`rf-chip ${
                        selectedCategory === cat && !trimmedQuery
                          ? "rf-chip-active"
                          : ""
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <p className="font-label text-[10px] uppercase tracking-[0.1em] text-ink/45">
                {totalElements === 0
                  ? "No products match your filters."
                  : `Showing ${firstVisible}–${lastVisible} of ${totalElements}`}
              </p>
            </div>

            <ProductList
              products={visibleProducts}
              onDelete={onDeleteProduct}
              onAddToCart={onAddToCart}
              onEdit={onEditProduct}
            />

            <Pagination
              page={page}
              totalPages={totalPages}
              totalElements={totalElements}
              itemLabel="product"
              loading={pageLoading}
              onPageChange={setPage}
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
