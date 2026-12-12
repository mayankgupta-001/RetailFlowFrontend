import { useEffect, useState } from "react";
import {
  Clock,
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
 * Demo status strip shown inside the signed-in shell.
 *
 * The owner (ADMIN_USERNAME) gets pause / resume and reset controls. A
 * demo visitor gets an explanation of what is editable and when the data
 * resets. When editing is paused the strip turns amber, because every
 * mutating API call from a non-owner account is rejected server-side.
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

  const hours = status.resetIntervalHours;
  const interval =
    hours > 0
      ? `every ${hours} ${hours === 1 ? "hour" : "hours"}`
      : "periodically";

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
        `Demo reset: ${result.products} products and ${result.sales} sales`,
        "success"
      );

      // Reload so every page picks up the new rows instead of showing
      // the pre-reset dashboard and product list.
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
    ? "border-indigo-200 bg-indigo-50/80"
    : paused
      ? "border-amber-200 bg-amber-50"
      : "border-slate-200 bg-white";

  const iconWrapClass = isOwner
    ? "bg-indigo-600 text-white"
    : paused
      ? "bg-amber-100 text-amber-700"
      : "bg-indigo-100 text-indigo-700";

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
      : `Visitors can edit the seeded workspace. It resets ${interval}.`
    : paused
      ? "You can browse the workspace, but creating, editing and deleting are disabled until the owner resumes editing."
      : isDemoUser
        ? `Everything is editable. The data is fake, so experiment freely — it resets ${interval}.`
        : `This deployment is a public sandbox. Data resets ${interval}.`;

  return (
    <>
      <div
        className={`mb-5 flex flex-col gap-3 rounded-2xl border px-4 py-3 shadow-sm shadow-slate-900/[0.02] sm:flex-row sm:items-center sm:justify-between ${containerClass}`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconWrapClass}`}
          >
            <Icon size={18} />
          </div>

          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{title}</p>

            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {description}
            </p>

            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
              <Clock size={12} className="text-slate-400" />
              Resets {interval}
            </span>
          </div>
        </div>

        {isOwner ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={toggleWrites}
              disabled={updating || resetting}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60"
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
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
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
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-amber-100 px-3 py-1.5 text-[11px] font-semibold text-amber-800 sm:self-auto">
            <LockKeyhole size={12} />
            Read-only
          </span>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo workspace?"
        message="Every product, sale, return, discount and non-owner user is replaced with freshly seeded demo data. Anything a visitor created is discarded."
        confirmLabel="Reset data"
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}
