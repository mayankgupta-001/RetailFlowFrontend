import { CalendarDays, LogOut, Menu, ShoppingCart } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

interface TopbarProps {
  onMenuClick?: () => void;
  cartCount?: number;
}

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/products": "Products",
  "/checkout": "Checkout",
  "/invoices": "Invoices",
  "/inventory": "Inventory",
  "/discounts": "Discounts",
  "/analytics": "Analytics",
  "/reports": "Sales Report",
  "/returns": "Returns",
  "/returns-report": "Returns Report",
  "/gst": "GST Report",
  "/users": "Users",
  "/settings": "Settings",
};

export default function Topbar({ onMenuClick, cartCount = 0 }: TopbarProps) {
  const location = useLocation();
  const { user, logout } = useAuth();

  const title = pageTitles[location.pathname] || "RetailFlow";

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-ink/10 bg-paper/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenuClick}
          className="rf-icon-button -ml-1 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={20} />
        </button>

        {/* Breadcrumb rather than a second page title: the page itself
            already renders an h1, and duplicating it wasted a third of
            the bar. */}
        <div className="min-w-0">
          <p className="font-label text-[9px] font-medium uppercase tracking-[0.18em] text-ink/40">
            RetailFlow
          </p>

          <p className="truncate text-[13px] font-semibold tracking-[-0.01em] text-ink">
            {title}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <span className="hidden items-center gap-1.5 rounded-md border border-ink/15 bg-paper-light px-2.5 py-1.5 font-label text-[10px] font-medium uppercase tracking-[0.1em] text-ink/55 md:inline-flex">
          <CalendarDays size={13} className="text-ink/40" />
          {today}
        </span>

        <Link
          to="/checkout"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-ink/15 bg-paper-light text-ink/60 transition hover:border-ink/35 hover:bg-white hover:text-ink"
          aria-label={`Cart, ${cartCount} item${cartCount === 1 ? "" : "s"}`}
        >
          <ShoppingCart size={17} />

          {cartCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-md bg-ochre px-1 font-label text-[9px] font-medium text-ink ring-2 ring-paper">
              {cartCount}
            </span>
          )}
        </Link>

        <div className="hidden items-center gap-2.5 border-l border-ink/10 pl-3 sm:flex">
          <div className="text-right">
            <p className="text-[13px] font-semibold leading-tight text-ink">
              {user?.username}
            </p>

            <p className="font-label text-[9px] font-medium uppercase tracking-[0.14em] text-ink/40">
              {user?.role}
            </p>
          </div>

          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-xs font-semibold text-paper">
            {user?.username?.charAt(0).toUpperCase() || "U"}
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="rf-icon-button"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut size={17} />
        </button>
      </div>
    </header>
  );
}
