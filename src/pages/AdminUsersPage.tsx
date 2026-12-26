import { useEffect, useState } from "react";

import { useNavigate } from "react-router-dom";

import {
  Pencil,
  RefreshCw,
  Shield,
  User,
  UserPlus,
  Users,
} from "lucide-react";

import type { Role, UpdateUserRequest, UserSummary } from "../types";

import { getUsers, register, updateUser } from "../api";

import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";

import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import EditUserModal from "../components/EditUserModal";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("CASHIER");
  const [submitting, setSubmitting] = useState(false);
  const [editingUser, setEditingUser] = useState<UserSummary | null>(null);

  const { user: currentUser, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await getUsers();

        if (cancelled) return;

        setUsers(data);
        setLoadError(null);
      } catch (err) {
        if (cancelled) return;

        setLoadError(
          err instanceof Error ? err.message : "Failed to load users"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function handleRefresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setSubmitting(true);

    try {
      await register({
        username,
        password,
        role,
      });

      showToast(
        `${role === "ADMIN" ? "Admin" : "Cashier"} account created`,
        "success"
      );

      setUsername("");
      setPassword("");
      setRole("CASHIER");

      // The new account should appear in the list without a reload.
      // Mark the list busy while it refreshes so the old rows are not
      // presented as the completed result.
      setLoading(true);
      setLoadError(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to create account",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateUser(
    id: number,
    request: UpdateUserRequest
  ): Promise<void> {
    const target = editingUser;
    const wasSelf =
      target !== null && target.username === currentUser?.username;

    const updated = await updateUser(id, request);

    setEditingUser(null);

    const identityOrRoleChanged =
      target !== null &&
      (updated.username !== target.username || updated.role !== target.role);

    // The JWT still carries the old username and role until the next
    // login. Sign out so the updated identity/role takes effect cleanly.
    if (wasSelf && identityOrRoleChanged) {
      showToast(
        "Account updated. Sign in again with your new details.",
        "info"
      );
      navigate("/login", { replace: true });
      logout();
      return;
    }

    const passwordChanged = request.password !== undefined;

    showToast(
      wasSelf && passwordChanged
        ? "Account updated. Use your new password next time you sign in."
        : "User updated",
      "success"
    );

    // Refresh the list so the updated username, role, and self marker
    // come from the backend without a page reload.
    setLoading(true);
    setLoadError(null);
    setReloadKey((key) => key + 1);
  }

  const adminCount = users.filter((entry) => entry.role === "ADMIN").length;
  const cashierCount = users.length - adminCount;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Users}
        eyebrow="Administration"
        title="Users"
        subtitle="Everyone who can sign in to this store."
        actions={
          users.length > 0 && (
            <span className="rf-badge-neutral">
              {users.length} account{users.length === 1 ? "" : "s"}
            </span>
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
        {/* Team list */}
        <section className="rf-card overflow-hidden">
          <div className="rf-card-header">
            <div>
              <h2 className="rf-section-title">Team</h2>

              <p className="rf-section-subtitle">
                {adminCount} admin{adminCount === 1 ? "" : "s"} ·{" "}
                {cashierCount} cashier{cashierCount === 1 ? "" : "s"}
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="rf-icon-button"
              title="Reload users"
              aria-label="Reload users"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {loadError && (
            <div className="border-b border-red-600/20 bg-red-600/10 px-5 py-3 text-sm text-red-700">
              <p>{loadError}</p>

              <button
                type="button"
                onClick={handleRefresh}
                className="mt-2 inline-flex items-center gap-1 rounded-md border border-red-600/25 bg-paper-light px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-600/10"
              >
                Try again
              </button>
            </div>
          )}

          {loading && users.length === 0 ? (
            <div className="divide-y divide-ink/[0.07]">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="flex animate-pulse items-center gap-3 px-5 py-4"
                >
                  <div className="h-9 w-9 rounded-full bg-ink/10" />

                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-ink/10" />
                    <div className="h-3 w-20 rounded bg-ink/[0.05]" />
                  </div>

                  <div className="h-5 w-16 rounded-full bg-ink/[0.05]" />
                </div>
              ))}
            </div>
          ) : users.length === 0 ? (
            !loadError && (
              <EmptyState
                icon={Users}
                title="No accounts found"
                message="Create the first account using the form beside this list."
              />
            )
          ) : (
            <div className="divide-y divide-ink/[0.07]">
              {users.map((entry) => {
                const isAdmin = entry.role === "ADMIN";
                const isSelf = entry.username === currentUser?.username;

                return (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 px-5 py-4 transition hover:bg-paper/60"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                        isAdmin
                          ? "bg-indigo-700/10 text-indigo-700"
                          : "bg-ink/[0.05] text-ink/70"
                      }`}
                    >
                      {entry.username.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate text-sm font-semibold text-ink/90">
                        {entry.username}

                        {isSelf && <span className="rf-badge-info">You</span>}
                      </p>

                      <p className="mt-0.5 text-xs text-ink/45">
                        Account #{entry.id}
                      </p>
                    </div>

                    <span
                      className={
                        isAdmin ? "rf-badge-info" : "rf-badge-neutral"
                      }
                    >
                      {isAdmin ? <Shield size={11} /> : <User size={11} />}
                      {isAdmin ? "Admin" : "Cashier"}
                    </span>

                    <button
                      type="button"
                      onClick={() => setEditingUser(entry)}
                      className="rf-icon-button"
                      title={`Edit ${entry.username}`}
                      aria-label={`Edit ${entry.username}`}
                    >
                      <Pencil size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Create account */}
        <section className="rf-card h-fit">
          <div className="rf-card-header">
            <div>
              <h2 className="rf-section-title">Create account</h2>

              <p className="rf-section-subtitle">
                Add a new administrator or cashier.
              </p>
            </div>

            <UserPlus size={18} className="text-ink/45" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 p-5">
            <div>
              <label htmlFor="new-user-username" className="rf-label">
                Username
              </label>

              <input
                id="new-user-username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="rf-input"
              />
            </div>

            <div>
              <label htmlFor="new-user-password" className="rf-label">
                Password
              </label>

              <input
                id="new-user-password"
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="rf-input"
              />
            </div>

            <div>
              <p className="rf-label">Account role</p>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRole("CASHIER")}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    role === "CASHIER"
                      ? "border-indigo-700 bg-indigo-700/10"
                      : "border-ink/10 hover:bg-paper"
                  }`}
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink/[0.05] text-ink/70">
                    <User size={18} />
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-ink/90">
                      Cashier
                    </p>

                    <p className="mt-0.5 text-xs text-ink/55">
                      Checkout and invoices
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole("ADMIN")}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    role === "ADMIN"
                      ? "border-indigo-700 bg-indigo-700/10"
                      : "border-ink/10 hover:bg-paper"
                  }`}
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-700/10 text-indigo-800">
                    <Shield size={18} />
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-ink/90">
                      Admin
                    </p>

                    <p className="mt-0.5 text-xs text-ink/55">
                      Full access
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="border-t border-ink/[0.07] pt-4">
              <button
                type="submit"
                disabled={submitting}
                className="rf-button-primary w-full py-3"
              >
                <UserPlus size={17} />

                {submitting ? "Creating..." : "Create account"}
              </button>
            </div>
          </form>
        </section>
      </div>

      {editingUser && (
        <EditUserModal
          key={editingUser.id}
          user={editingUser}
          isSelf={editingUser.username === currentUser?.username}
          onClose={() => setEditingUser(null)}
          onSave={handleUpdateUser}
        />
      )}
    </div>
  );
}
