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
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur sm:px-6">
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
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            RetailFlow
          </p>

          <p className="truncate text-sm font-semibold text-slate-800">
            {title}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 md:inline-flex">
          <CalendarDays size={14} className="text-slate-400" />
          {today}
        </span>

        <Link
          to="/checkout"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label={`Cart, ${cartCount} item${cartCount === 1 ? "" : "s"}`}
        >
          <ShoppingCart size={18} />

          {cartCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
              {cartCount}
            </span>
          )}
        </Link>

        <div className="hidden items-center gap-2.5 border-l border-slate-200 pl-3 sm:flex">
          <div className="text-right">
            <p className="text-sm font-semibold leading-tight text-slate-800">
              {user?.username}
            </p>

            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {user?.role}
            </p>
          </div>

          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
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
