import { useEffect, useRef, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import type {
  CartItem,
  CreateProductRequest,
  Product,
  UpdateProductRequest,
} from "./types";

import {
  createProduct,
  deleteProduct,
  getProducts,
  updateProduct,
} from "./api";

import ProductsPage from "./pages/ProductsPage";
import DashboardPage from "./pages/DashboardPage";
import CheckoutPage from "./pages/CheckoutPage";
import InvoicesPage from "./pages/InvoicesPage";
import InventoryPage from "./pages/InventoryPage";
import DiscountsPage from "./pages/DiscountsPage";
import SalesReportPage from "./pages/SalesReportPage";
import LoginPage from "./pages/LoginPage";
import LandingPage from "./pages/LandingPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import GstReportPage from "./pages/GstReportPage";
import SettingsPage from "./pages/SettingsPage";
import ReturnsPage from "./pages/ReturnsPage";
import ReturnsReportPage from "./pages/ReturnsReportPage";

import ProtectedRoute from "./components/ProtectedRoute";
import EditProductModal from "./components/EditProductModal";
import ConfirmDialog from "./components/ConfirmDialog";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import DemoBanner from "./components/DemoBanner";

import {
  ToastProvider,
  useToast,
} from "./contexts/ToastContext";

import {
  AuthProvider,
  useAuth,
} from "./contexts/AuthContext";

const SIDEBAR_COLLAPSED_KEY = "retailflow_sidebar_collapsed";

function AppContent() {
  const [products, setProducts] = useState<Product[]>([]);
  // Bumped whenever the shared catalogue reloads so the paginated
  // products page refetches its current page after add/edit/delete.
  const [productsVersion, setProductsVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);

  const [editingProduct, setEditingProduct] =
    useState<Product | null>(null);

  const [deletingProductId, setDeletingProductId] =
    useState<number | null>(null);

  // Mobile navigation drawer. The sidebar is always visible on lg+.
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Desktop icon rail. Remembered so the layout survives a reload.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((previous) => {
      const next = !previous;

      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // Storage can be unavailable; the toggle still works this session.
      }

      return next;
    });
  }

  const { showToast } = useToast();

  const {
    isAuthenticated,
    isAdmin,
  } = useAuth();

  const productRequestId = useRef(0);

  // On desktop the shell pins the rail and topbar, so the right-hand
  // column is the scroll container. Reset it (and the window on mobile)
  // whenever the route changes so navigation never lands mid-page.
  const contentRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  async function loadProducts(options?: {
    silent?: boolean;
  }) {
    const requestId = ++productRequestId.current;

    // Only the first paint shows skeletons. Refreshes triggered by a
    // sale or a stock adjustment keep the current screen intact.
    if (!options?.silent) {
      setLoading(true);
    }

    try {
      const data = await getProducts();

      // A slower response must not overwrite a newer product list.
      if (requestId !== productRequestId.current) return;

      setProducts(data);
      setProductsVersion((version) => version + 1);
      setError(null);
    } catch (err) {
      if (
        options?.silent ||
        requestId !== productRequestId.current
      ) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Failed to load products"
      );
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }

  // Stock moves on the server during checkout, void and inventory
  // adjustments. Refreshing here keeps every screen that reads the
  // product list (catalogue, low-stock banner, dashboard) in sync
  // without a page reload.
  function refreshStock() {
    void loadProducts({ silent: true });
  }

  useEffect(() => {
    if (isAuthenticated) {
      loadProducts();
    }
  }, [isAuthenticated]);

  async function handleAddProduct(
    request: CreateProductRequest
  ) {
    await createProduct(request);

    await loadProducts();

    showToast(
      "Product added successfully",
      "success"
    );
  }

  async function handleUpdateProduct(
    id: number,
    request: UpdateProductRequest
  ) {
    await updateProduct(id, request);

    await loadProducts();

    showToast(
      "Product updated successfully",
      "success"
    );
  }

  async function confirmDelete() {
    if (deletingProductId === null) return;

    try {
      await deleteProduct(deletingProductId);

      await loadProducts();

      showToast(
        "Product deleted successfully",
        "success"
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Failed to delete product",
        "error"
      );
    } finally {
      setDeletingProductId(null);
    }
  }

  function handleAddToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find(
        (item) => item.product.id === product.id
      );

      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item
        );
      }

      return [
        ...prev,
        {
          product,
          quantity: 1,
        },
      ];
    });

    showToast(
      `${product.name} added to cart`,
      "info"
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route
          path="/"
          element={<LandingPage />}
        />

        <Route
          path="/login"
          element={<LoginPage />}
        />

        <Route
          path="*"
          element={
            <Navigate
              to="/"
              replace
            />
          }
        />
      </Routes>
    );
  }

  return (
    <div className="min-h-screen bg-paper font-body text-ink antialiased lg:h-screen lg:overflow-hidden">
      {/* Navigation (drawer on mobile, fixed rail on desktop) */}
      <Sidebar
        cartCount={cart.length}
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
      />

      {/* Main Content */}
      <div
        ref={contentRef}
        className={`rf-scroll-area flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out lg:h-screen lg:overflow-y-auto ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <Topbar
          onMenuClick={() => setMobileNavOpen(true)}
          cartCount={cart.length}
        />

        <main className="rf-page">
          <DemoBanner />

          <Routes>
            <Route
              path="/"
              element={
                <Navigate
                  to={isAdmin ? "/dashboard" : "/products"}
                  replace
                />
              }
            />

            <Route
              path="/login"
              element={
                <Navigate
                  to={isAdmin ? "/dashboard" : "/products"}
                  replace
                />
              }
            />

            {/* Dashboard — ADMIN only */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute adminOnly>
                  <DashboardPage products={products} />
                </ProtectedRoute>
              }
            />

            {/* Analytics — ADMIN only */}
            <Route
              path="/analytics"
              element={
                <ProtectedRoute adminOnly>
                  <AnalyticsPage />
                </ProtectedRoute>
              }
            />

            {/* Products */}
            <Route
              path="/products"
              element={
                <ProtectedRoute>
                  <ProductsPage
                    products={products}
                    refreshToken={productsVersion}
                    loading={loading}
                    error={error}
                    onAddProduct={handleAddProduct}
                    onDeleteProduct={(id) =>
                      setDeletingProductId(id)
                    }
                    onEditProduct={setEditingProduct}
                    onAddToCart={handleAddToCart}
                  />
                </ProtectedRoute>
              }
            />

            {/* Checkout */}
            <Route
              path="/checkout"
              element={
                <ProtectedRoute>
                  <CheckoutPage
                    cart={cart}
                    setCart={setCart}
                    products={products}
                    onStockChanged={refreshStock}
                  />
                </ProtectedRoute>
              }
            />

            {/* Invoices */}
            <Route
              path="/invoices"
              element={
                <ProtectedRoute>
                  <InvoicesPage />
                </ProtectedRoute>
              }
            />

            {/* Inventory */}
            <Route
              path="/inventory"
              element={
                <ProtectedRoute adminOnly>
                  <InventoryPage
                    products={products}
                    onStockChanged={refreshStock}
                  />
                </ProtectedRoute>
              }
            />

            {/* Discounts */}
            <Route
              path="/discounts"
              element={
                <ProtectedRoute adminOnly>
                  <DiscountsPage />
                </ProtectedRoute>
              }
            />

            {/* Reports */}
            <Route
              path="/reports"
              element={
                <ProtectedRoute adminOnly>
                  <SalesReportPage onStockChanged={refreshStock} />
                </ProtectedRoute>
              }
            />

            {/* Returns & refunds */}
            <Route
              path="/returns"
              element={
                <ProtectedRoute adminOnly>
                  <ReturnsPage onStockChanged={refreshStock} />
                </ProtectedRoute>
              }
            />

            {/* Returns report */}
            <Route
              path="/returns-report"
              element={
                <ProtectedRoute adminOnly>
                  <ReturnsReportPage />
                </ProtectedRoute>
              }
            />

            {/* GST report */}
            <Route
              path="/gst"
              element={
                <ProtectedRoute adminOnly>
                  <GstReportPage />
                </ProtectedRoute>
              }
            />

            {/* Users */}
            <Route
              path="/users"
              element={
                <ProtectedRoute adminOnly>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />

            {/* Store settings */}
            <Route
              path="/settings"
              element={
                <ProtectedRoute adminOnly>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route
              path="*"
              element={
                <Navigate
                  to="/products"
                  replace
                />
              }
            />
          </Routes>
        </main>
      </div>

      {/* Edit Product */}
      <EditProductModal
        product={editingProduct}
        onClose={() =>
          setEditingProduct(null)
        }
        onSave={handleUpdateProduct}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={
          deletingProductId !== null
        }
        title="Delete product"
        message="This can't be undone. Are you sure you want to delete this product?"
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() =>
          setDeletingProductId(null)
        }
      />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;