import { useEffect, useState } from "react";
import {
  FlaskConical,
  LoaderCircle,
  LockKeyhole,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

import {
  getDemoStatus,
  resetDemoData,
  setDemoWrites,
} from "../api";
import type { DemoStatus } from "../types";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import ConfirmDialog from "./ConfirmDialog";

/*
 * Demo status strip shown at the top of the signed-in workspace.
 *
 * The owner (ADMIN_USERNAME) gets pause / resume and manual reset
 * controls. A demo visitor gets an explanation of what is editable and
 * that nothing resets automatically. When editing is paused the strip
 * turns amber, because every mutating API call from a non-owner account
 * is rejected server-side.
 */
export default function DemoBanner() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [updating, setUpdating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    let active = true;

    getDemoStatus()
      .then((next) => {
        if (active) setStatus(next);
      })
      .catch(() => {
        // A demo banner must never break the rest of the shell.
      });

    return () => {
      active = false;
    };
  }, []);

  if (!status?.enabled) {
    return null;
  }

  const isOwner = status.canManage;
  const isDemoUser = status.username === user?.username;
  const paused = !status.writesEnabled;

  async function toggleWrites() {
    if (!status) return;

    setUpdating(true);

    try {
      const next = await setDemoWrites(!status.writesEnabled);

      setStatus(next);

      showToast(
        next.writesEnabled
          ? "Demo editing resumed for all accounts"
          : "Demo editing paused for every non-owner account",
        "success"
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not update demo editing",
        "error"
      );
    } finally {
      setUpdating(false);
    }
  }

  async function handleReset() {
    setConfirmReset(false);
    setResetting(true);

    try {
      const result = await resetDemoData();

      showToast(
        `Demo workspace cleared: ${result.products} products and ${result.sales} sales removed`,
        "success"
      );

      // Reload so every page picks up the cleared state instead of
      // showing the pre-reset dashboard and product list.
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not reset demo data",
        "error"
      );

      setResetting(false);
    }
  }

  const containerClass = isOwner
    ? "border-indigo-700/20 bg-indigo-700/[0.06]"
    : paused
      ? "border-amber-500/30 bg-amber-400/10"
      : "border-ink/10 bg-paper-light";

  const iconWrapClass = isOwner
    ? "bg-indigo-700 text-paper-light"
    : paused
      ? "bg-ochre text-ink"
      : "bg-indigo-700/10 text-indigo-800";

  const Icon = isOwner
    ? FlaskConical
    : paused
      ? ShieldAlert
      : isDemoUser
        ? FlaskConical
        : LockKeyhole;

  const title = isOwner
    ? paused
      ? "Demo editing is paused"
      : "Demo workspace is live"
    : paused
      ? "Demo editing is paused"
      : isDemoUser
        ? "You're exploring the demo"
        : "RetailFlow demo workspace";

  const description = isOwner
    ? paused
      ? "Visitors can browse, but every change is blocked. Only your owner account can still write and resume editing."
      : "Visitors start with an empty workspace. Nothing resets automatically — use Reset data to clear everything manually."
    : paused
      ? "You can browse the workspace, but creating, editing and deleting are disabled until the owner resumes editing."
      : isDemoUser
        ? "Everything is editable. The workspace starts empty and is only cleared when the owner manually resets it."
        : "This deployment is a public demo workspace. Data is cleared only when the owner manually resets it.";

  return (
    <>
      <div
        className={`mb-5 flex flex-col gap-3 rounded-xl border px-4 py-3 shadow-[0_1px_0_rgba(22,23,19,0.03)] sm:flex-row sm:items-center sm:justify-between ${containerClass}`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconWrapClass}`}
          >
            <Icon size={18} />
          </div>

          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-[-0.01em] text-ink">
              {title}
            </p>

            <p className="mt-0.5 text-xs leading-relaxed text-ink/55">
              {description}
            </p>

            <span className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-paper-light/70 px-2 py-0.5 font-label text-[10px] font-medium uppercase tracking-[0.12em] text-ink/50 ring-1 ring-inset ring-ink/10">
              <RefreshCw size={12} className="text-ink/40" />
              Manual reset only
            </span>
          </div>
        </div>

        {isOwner ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={toggleWrites}
              disabled={updating || resetting}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-ink/20 bg-paper-light px-3 py-2 text-xs font-semibold text-ink/80 transition hover:border-ink/40 hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updating ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : paused ? (
                <Play size={14} />
              ) : (
                <Pause size={14} />
              )}

              {paused ? "Resume editing" : "Pause editing"}
            </button>

            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={updating || resetting}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-600/25 bg-red-600/10 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-600/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resetting ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}

              {resetting ? "Resetting..." : "Reset data"}
            </button>
          </div>
        ) : paused ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md bg-amber-400/25 px-3 py-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.1em] text-amber-900 sm:self-auto">
            <LockKeyhole size={12} />
            Read-only
          </span>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo workspace?"
        message="This permanently deletes every product, sale, payment, return, discount, store setting and visitor account. No sample data is created afterwards, so the workspace stays empty."
        confirmLabel="Reset data"
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}
