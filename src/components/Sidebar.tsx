import {
  Package,
  Boxes,
  ShoppingCart,
  Receipt,
  ReceiptText,
  BarChart3,
  ChartColumn,
  Users,
  Settings,
  LogOut,
  Percent,
  LayoutDashboard,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { getReturns } from "../api";
import { RETURNS_CHANGED_EVENT } from "../utils/returns";

interface SidebarProps {
  cartCount?: number;
  /** Mobile drawer visibility. On lg+ the sidebar is always shown. */
  open?: boolean;
  onClose?: () => void;
}

const navigation = [
  {
    name: "Products",
    path: "/products",
    icon: Package,
  },
  {
    name: "Checkout",
    path: "/checkout",
    icon: ShoppingCart,
  },
  {
    name: "Invoices",
    path: "/invoices",
    icon: Receipt,
  },
];

const adminNavigation = [
  {
    name: "Analytics",
    path: "/analytics",
    icon: ChartColumn,
  },
  {
    name: "Inventory",
    path: "/inventory",
    icon: Boxes,
  },
  {
    name: "Discounts",
    path: "/discounts",
    icon: Percent,
  },
  {
    name: "Returns",
    path: "/returns",
    icon: RotateCcw,
  },
  {
    name: "Returns Report",
    path: "/returns-report",
    icon: ChartColumn,
  },
  {
    name: "Sales Report",
    path: "/reports",
    icon: BarChart3,
  },
  {
    name: "GST Report",
    path: "/gst",
    icon: ReceiptText,
  },
  {
    name: "Users",
    path: "/users",
    icon: Users,
  },
  {
    name: "Settings",
    path: "/settings",
    icon: Settings,
  },
];

function navLinkClass(isActive: boolean) {
  return `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive
      ? "bg-indigo-600 text-white shadow-lg shadow-indigo-950/30"
      : "text-slate-400 hover:bg-white/5 hover:text-white"
  }`;
}

export default function Sidebar({
  cartCount = 0,
  open = false,
  onClose,
}: SidebarProps) {
  const { isAdmin, user, logout } = useAuth();
  const [pendingReturns, setPendingReturns] = useState(0);

  // Best-effort badge: the admin queue is the source of truth, and a
  // failed count must never break navigation.
  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    function loadPendingReturns() {
      getReturns({ status: "PENDING", page: 0, size: 1 })
        .then((data) => {
          if (!cancelled) setPendingReturns(data.totalElements);
        })
        .catch(() => {
          // Ignore: the badge is optional.
        });
    }

    loadPendingReturns();
    window.addEventListener(RETURNS_CHANGED_EVENT, loadPendingReturns);

    return () => {
      cancelled = true;
      window.removeEventListener(RETURNS_CHANGED_EVENT, loadPendingReturns);
    };
  }, [isAdmin]);

  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm transition-opacity duration-200 lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-slate-950 text-white transition-transform duration-200 lg:w-64 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Logo */}
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold shadow-lg shadow-indigo-950/40">
              R
            </div>

            <div>
              <h1 className="font-bold tracking-tight">RetailFlow</h1>

              <p className="text-xs text-slate-500">Retail management</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-6">
          <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Workspace
          </p>

          {isAdmin && (
            <NavLink
              to="/dashboard"
              onClick={onClose}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <LayoutDashboard size={18} className="shrink-0" />
              <span>Dashboard</span>
            </NavLink>
          )}

          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onClose}
                className={({ isActive }) => navLinkClass(isActive)}
              >
                <Icon size={18} className="shrink-0" />

                <span>{item.name}</span>

                {item.path === "/checkout" && cartCount > 0 && (
                  <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-bold text-indigo-700">
                    {cartCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          {isAdmin && (
            <>
              <div className="my-6 border-t border-white/10" />

              <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Administration
              </p>

              {adminNavigation.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onClose}
                    className={({ isActive }) => navLinkClass(isActive)}
                  >
                    <Icon size={18} className="shrink-0" />
                    <span>{item.name}</span>

                    {item.path === "/returns" && pendingReturns > 0 && (
                      <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-amber-950">
                        {pendingReturns}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </>
          )}
        </nav>

        {/* User */}
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500 font-semibold">
              {user?.username?.charAt(0).toUpperCase() || "U"}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">
                {user?.username || "User"}
              </p>

              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {user?.role || "User"}
              </p>
            </div>

            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-white/5 hover:text-white"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
