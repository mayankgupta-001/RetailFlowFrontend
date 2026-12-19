import {
  BarChart3,
  Boxes,
  ChartColumn,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  Receipt,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { getReturns } from "../api";
import { RETURNS_CHANGED_EVENT } from "../utils/returns";

interface SidebarProps {
  cartCount?: number;
  /** Mobile drawer visibility. On lg+ the sidebar is always shown. */
  open?: boolean;
  onClose?: () => void;
  /** Desktop icon-only rail. The mobile drawer always shows labels. */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavEntry {
  name: string;
  path: string;
  icon: typeof Package;
}

type Badge = {
  count: number;
  tone: "indigo" | "amber";
};

const workspaceNavigation: NavEntry[] = [
  { name: "Products", path: "/products", icon: Package },
  { name: "Checkout", path: "/checkout", icon: ShoppingCart },
  { name: "Invoices", path: "/invoices", icon: Receipt },
];

const operationsNavigation: NavEntry[] = [
  { name: "Inventory", path: "/inventory", icon: Boxes },
  { name: "Discounts", path: "/discounts", icon: Percent },
  { name: "Returns", path: "/returns", icon: RotateCcw },
];

const administrationNavigation: NavEntry[] = [
  { name: "Analytics", path: "/analytics", icon: ChartColumn },
  { name: "Sales Report", path: "/reports", icon: BarChart3 },
  { name: "Returns Report", path: "/returns-report", icon: FileBarChart },
  { name: "GST Report", path: "/gst", icon: ReceiptText },
  { name: "Users", path: "/users", icon: Users },
  { name: "Settings", path: "/settings", icon: Settings },
];

function NavSection({
  label,
  collapsed,
  children,
}: {
  label: string;
  collapsed: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`mt-5 ${
        collapsed
          ? "lg:mt-2 lg:border-t lg:border-paper/10 lg:pt-2"
          : ""
      }`}
    >
      <p
        className={`mb-2 px-3 font-label text-[9px] font-medium uppercase tracking-[0.18em] text-paper/35 ${
          collapsed ? "lg:hidden" : ""
        }`}
      >
        {label}
      </p>

      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function NavItem({
  item,
  badge,
  collapsed,
  onClose,
}: {
  item: NavEntry;
  badge?: Badge;
  collapsed: boolean;
  onClose?: () => void;
}) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.path}
      onClick={onClose}
      title={collapsed ? item.name : undefined}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium leading-5 transition-colors duration-150 ${
          collapsed ? "lg:justify-center lg:gap-0 lg:px-0" : ""
        } ${
          isActive
            ? "bg-paper text-ink shadow-[0_1px_0_rgba(255,255,255,0.08)]"
            : "text-paper/60 hover:bg-white/[0.06] hover:text-paper"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            aria-hidden="true"
            className={`absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-ochre transition-opacity duration-150 ${
              isActive ? "opacity-100" : "opacity-0"
            }`}
          />

          <Icon
            size={17}
            strokeWidth={1.9}
            className={`shrink-0 transition-colors duration-150 ${
              isActive
                ? "text-indigo-700"
                : "text-paper/40 group-hover:text-paper/80"
            }`}
          />

          <span className={`truncate ${collapsed ? "lg:sr-only" : ""}`}>
            {item.name}
          </span>

          {badge ? (
            <>
              {/* Full count on mobile and in the expanded rail. */}
              <span className={`ml-auto flex ${collapsed ? "lg:hidden" : ""}`}>
                <CountBadge count={badge.count} tone={badge.tone} />
              </span>

              {/* A dot keeps the count visible without widening the icon rail. */}
              {collapsed && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1.5 top-1.5 hidden h-1.5 w-1.5 rounded-full ring-2 ring-ink lg:block ${
                    badge.tone === "amber" ? "bg-ochre" : "bg-indigo-400"
                  }`}
                />
              )}
            </>
          ) : null}
        </>
      )}
    </NavLink>
  );
}

function CountBadge({ count, tone }: Badge) {
  return (
    <span
      className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-md px-1.5 font-label text-[10px] font-medium tabular-nums ring-1 ring-inset ${
        tone === "amber"
          ? "bg-ochre text-ink ring-ink/10"
          : "bg-indigo-700 text-white ring-white/10"
      }`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default function Sidebar({
  cartCount = 0,
  open = false,
  onClose,
  collapsed = false,
  onToggleCollapse,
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

  function badgeFor(path: string): Badge | undefined {
    if (path === "/checkout" && cartCount > 0) {
      return { count: cartCount, tone: "indigo" };
    }

    if (path === "/returns" && pendingReturns > 0) {
      return { count: pendingReturns, tone: "amber" };
    }

    return undefined;
  }

  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-ink/60 backdrop-blur-sm transition-opacity duration-200 lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col overflow-hidden border-r border-white/[0.06] bg-ink text-paper transition-[width,transform] duration-200 lg:translate-x-0 ${
          collapsed ? "lg:w-20" : "lg:w-64"
        } ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Brand and desktop collapse toggle */}
        <div className="flex h-16 shrink-0 items-center border-b border-paper/10 px-5">
          <div
            className={`flex min-w-0 flex-1 items-center gap-3 ${
              collapsed ? "lg:hidden" : ""
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper text-sm font-semibold text-ink">
              R
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold tracking-[-0.02em] text-paper">
                RetailFlow
              </h1>

              <p className="truncate font-label text-[9px] font-medium uppercase tracking-[0.16em] text-paper/40">
                Retail management
              </p>
            </div>
          </div>

          {onToggleCollapse &&
            (collapsed ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="mx-auto hidden h-9 w-9 items-center justify-center rounded-lg bg-paper/[0.06] text-paper/60 ring-1 ring-inset ring-paper/10 transition hover:bg-paper/10 hover:text-paper lg:flex"
                title="Expand sidebar"
                aria-label="Expand sidebar"
                aria-controls="app-sidebar"
                aria-expanded="false"
              >
                <PanelLeftOpen size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden rounded-lg p-1.5 text-paper/40 transition hover:bg-paper/10 hover:text-paper lg:flex"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                aria-controls="app-sidebar"
                aria-expanded="true"
              >
                <PanelLeftClose size={18} />
              </button>
            ))}

          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-lg p-1.5 text-paper/50 transition hover:bg-paper/10 hover:text-paper lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="rf-sidebar-scroll relative flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
          {isAdmin && (
            <NavItem
              item={{
                name: "Dashboard",
                path: "/dashboard",
                icon: LayoutDashboard,
              }}
              collapsed={collapsed}
              onClose={onClose}
            />
          )}

          <NavSection label="Workspace" collapsed={collapsed}>
            {workspaceNavigation.map((item) => (
              <NavItem
                key={item.path}
                item={item}
                badge={badgeFor(item.path)}
                collapsed={collapsed}
                onClose={onClose}
              />
            ))}
          </NavSection>

          {isAdmin && (
            <>
              <NavSection label="Operations" collapsed={collapsed}>
                {operationsNavigation.map((item) => (
                  <NavItem
                    key={item.path}
                    item={item}
                    badge={badgeFor(item.path)}
                    collapsed={collapsed}
                    onClose={onClose}
                  />
                ))}
              </NavSection>

              <NavSection label="Administration" collapsed={collapsed}>
                {administrationNavigation.map((item) => (
                  <NavItem
                    key={item.path}
                    item={item}
                    collapsed={collapsed}
                    onClose={onClose}
                  />
                ))}
              </NavSection>
            </>
          )}
        </nav>

        {/* Signed-in user */}
        <div className="relative shrink-0 border-t border-paper/10 p-3">
          <div
            className={`flex items-center gap-2.5 rounded-lg bg-paper/[0.05] p-2 ring-1 ring-inset ring-paper/10 ${
              collapsed ? "lg:hidden" : ""
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper text-xs font-semibold text-ink">
              {user?.username?.charAt(0).toUpperCase() || "U"}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-5 text-paper">
                {user?.username || "User"}
              </p>

              <p className="truncate font-label text-[9px] font-medium uppercase tracking-[0.14em] text-paper/40">
                {user?.role || "User"}
              </p>
            </div>

            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-1.5 text-paper/40 transition hover:bg-paper/10 hover:text-paper"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>

          {collapsed && (
            <div className="hidden justify-center lg:flex">
              <div
                title={`${user?.username || "User"} · ${user?.role || "User"}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-paper text-xs font-semibold text-ink"
              >
                {user?.username?.charAt(0).toUpperCase() || "U"}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
