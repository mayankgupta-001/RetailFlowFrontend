import { useState } from "react";

import { Shield, User, X } from "lucide-react";

import type { Role, UpdateUserRequest, UserSummary } from "../types";

interface EditUserModalProps {
  user: UserSummary;
  isSelf: boolean;
  onClose: () => void;
  onSave: (id: number, request: UpdateUserRequest) => Promise<void>;
}

/*
 * Mount one modal per edited user (keyed by id in AdminUsersPage) so the
 * form starts from that account's saved username and role each time.
 */
export default function EditUserModal({
  user,
  isSelf,
  onClose,
  onSave,
}: EditUserModalProps) {
  const [username, setUsername] = useState(user.username);
  const [role, setRole] = useState<Role>(user.role);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleClose() {
    if (!submitting) onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (submitting) return;

    if (!username.trim()) {
      setError("Username is required");
      return;
    }

    // Blank/whitespace-only passwords keep the existing hash on the
    // backend. A non-blank password must meet the same length rule.
    if (password.trim() !== "" && password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    const request: UpdateUserRequest = {
      username,
      role,
      ...(password.trim() !== "" ? { password } : {}),
    };

    setSubmitting(true);
    setError(null);

    try {
      await onSave(user.id, request);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit user"
      onClick={handleClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-ink/15 bg-paper-light shadow-[6px_6px_0_0_rgba(22,23,19,0.12)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink/[0.07] px-6 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-ink">Edit user</h3>

            <p className="mt-0.5 truncate text-xs text-ink/45">
              {user.username} · Account #{user.id}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rf-icon-button -mr-2 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-600/25 bg-red-600/10 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          {isSelf && (
            <p className="rounded-xl bg-paper p-3 text-xs leading-relaxed text-ink/55">
              You&apos;re editing your own account. Changing your username or
              role will sign you out so you can sign in again with the updated
              details. Changing only your password keeps you signed in.
            </p>
          )}

          <div>
            <label htmlFor="edit-user-username" className="rf-label">
              Username
            </label>

            <input
              id="edit-user-username"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              className="rf-input"
            />
          </div>

          <div>
            <p className="rf-label">Account role</p>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={role === "CASHIER"}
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
                  <p className="text-sm font-semibold text-ink/90">Cashier</p>

                  <p className="mt-0.5 text-xs text-ink/55">
                    Checkout and invoices
                  </p>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={role === "ADMIN"}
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
                  <p className="text-sm font-semibold text-ink/90">Admin</p>

                  <p className="mt-0.5 text-xs text-ink/55">Full access</p>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="edit-user-password" className="rf-label">
              New password (optional)
            </label>

            <input
              id="edit-user-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep current password"
              className="rf-input"
            />

            <p className="rf-hint">
              Minimum 6 characters. Leave blank to keep the current password.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-ink/[0.07] bg-paper/60 px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rf-button-secondary disabled:cursor-not-allowed disabled:opacity-40"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="rf-button-primary"
          >
            {submitting ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
