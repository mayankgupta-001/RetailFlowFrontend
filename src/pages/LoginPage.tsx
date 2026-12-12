import { useEffect, useState } from "react";
import {
  ArrowRight,
  Clock,
  FlaskConical,
  LoaderCircle,
  LogIn,
  ShieldAlert,
  Store,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { getDemoStatus } from "../api";
import type { DemoStatus } from "../types";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [demoStatus, setDemoStatus] = useState<DemoStatus | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    getDemoStatus()
      .then((next) => {
        if (active) setDemoStatus(next);
      })
      .catch(() => {
        // The demo card is optional; the normal login form still works.
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setSubmitting(true);
    setError(null);

    try {
      await login(username, password);

      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    if (!demoStatus?.username || !demoStatus.password) return;

    setDemoLoading(true);
    setError(null);

    try {
      await login(demoStatus.username, demoStatus.password);

      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open the demo"
      );
    } finally {
      setDemoLoading(false);
    }
  }

  const hours = demoStatus?.resetIntervalHours ?? 0;
  const interval =
    hours > 0
      ? `every ${hours} ${hours === 1 ? "hour" : "hours"}`
      : "periodically";

  const demoReady = Boolean(
    demoStatus?.enabled && demoStatus.username && demoStatus.password
  );

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-12">
      {/* Soft glow so the dark backdrop is not a flat black rectangle. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[32rem] w-[32rem] -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl"
      />

      <div className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xl shadow-indigo-950/40">
            <Store size={27} />
          </div>

          <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
            RetailFlow
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Retail management made simple.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-white/10 bg-white p-6 shadow-2xl sm:p-8"
        >
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">Welcome back</h2>

            <p className="mt-1 text-sm text-slate-500">
              Sign in to continue to your workspace.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-5">
            <div>
              <label className="rf-label">Username</label>

              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="rf-input"
                placeholder="Enter your username"
                autoFocus
              />
            </div>

            <div>
              <label className="rf-label">Password</label>

              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rf-input"
                placeholder="Enter your password"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="rf-button-primary w-full py-3"
            >
              <LogIn size={17} />

              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </div>
        </form>

        {demoReady && demoStatus && (
          <div className="mt-4 rounded-2xl border border-indigo-400/30 bg-indigo-50/95 p-5 shadow-2xl shadow-indigo-950/30 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                <FlaskConical size={19} />
              </div>

              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  Try the live demo
                </p>

                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Full admin access to a seeded retail workspace. Explore
                  checkout, returns, inventory, reports and settings. The data
                  resets {interval}.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-indigo-100 bg-white px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Username
                </p>

                <p className="mt-0.5 truncate font-mono text-sm font-semibold text-slate-800">
                  {demoStatus.username}
                </p>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-white px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Password
                </p>

                <p className="mt-0.5 truncate font-mono text-sm font-semibold text-slate-800">
                  {demoStatus.password}
                </p>
              </div>
            </div>

            {!demoStatus.writesEnabled && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                <ShieldAlert size={14} className="mt-0.5 shrink-0" />
                Editing is paused by the administrator, but you can still sign in
                and browse everything.
              </div>
            )}

            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={demoLoading}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {demoLoading ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <ArrowRight size={16} />
              )}

              {demoLoading ? "Opening the demo..." : "Enter the demo workspace"}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <Clock size={12} />
              Resets {interval} · No sign-up needed
            </p>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          RetailFlow · Retail management system
        </p>
      </div>
    </div>
  );
}
