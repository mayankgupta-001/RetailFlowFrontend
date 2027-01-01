import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  FlaskConical,
  LoaderCircle,
  LogIn,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { getDemoStatus } from "../api";
import type { DemoStatus } from "../types";

const signInPoints = [
  "Barcode billing & printed receipts",
  "Live stock alerts as you sell",
  "GST-ready reports & exports",
];

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [demoStatus, setDemoStatus] = useState<DemoStatus | null>(null);
  const [demoSubmitting, setDemoSubmitting] = useState(false);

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

    setDemoSubmitting(true);
    setError(null);

    try {
      await login(demoStatus.username, demoStatus.password);

      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open the demo"
      );
    } finally {
      setDemoSubmitting(false);
    }
  }

  const demoReady = Boolean(
    demoStatus?.enabled && demoStatus.username && demoStatus.password
  );

  return (
    <div className="min-h-screen bg-paper font-body text-ink antialiased selection:bg-indigo-700 selection:text-paper-light lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      {/* Editorial panel: the day at a glance */}
      <aside className="relative hidden flex-col overflow-hidden bg-ink p-10 text-paper lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-24 h-[26rem] w-[26rem] rotate-[8deg] rounded-[2.5rem] bg-indigo-700"
        >
          <div className="absolute inset-0 rounded-[2.5rem] bg-[radial-gradient(rgba(255,253,247,0.22)_1.2px,transparent_1.2px)] bg-[size:14px_14px]" />
        </div>

        <Link
          to="/"
          className="relative z-10 inline-flex w-fit items-center gap-2.5 rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper text-sm font-semibold text-ink">
            R
          </span>
          <span className="text-[17px] font-semibold tracking-[-0.02em]">
            RetailFlow
          </span>
        </Link>

        <div className="relative z-10 max-w-lg py-10">
          <p className="flex items-center gap-2.5 font-label text-[10px] font-medium uppercase tracking-[0.2em] text-ochre">
            <span aria-hidden="true" className="h-1.5 w-1.5 bg-ochre" />
            Your store, one quiet screen
          </p>

          <h1 className="mt-5 text-[2.9rem] font-semibold leading-[0.98] tracking-[-0.045em] text-paper xl:text-[3.5rem]">
            Open. Sell. Close.
            <span className="mt-1 block font-display text-[1.14em] font-normal italic leading-[0.9] tracking-[-0.025em] text-ochre">
              Repeat.
            </span>
          </h1>

          <p className="mt-6 max-w-md text-[15px] leading-7 text-paper/60">
            Billing, stock, offers, returns and reports are right where you
            left them — on the same quiet screen.
          </p>

          <ul className="mt-8 max-w-sm space-y-3 border-t border-paper/15 pt-6 font-label text-[10px] uppercase tracking-[0.14em] text-paper/55">
            {signInPoints.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="h-1 w-1 shrink-0 bg-ochre"
                />
                {point}
              </li>
            ))}
          </ul>

          <div className="mt-10 hidden max-w-[290px] -rotate-[1.5deg] drop-shadow-[0_18px_18px_rgba(0,0,0,0.28)] [@media(min-height:820px)]:block">
            <div className="rf-receipt bg-paper-light px-5 pb-9 pt-4 font-label text-[10px] leading-[1.8] text-ink">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium tracking-[0.12em]">
                  COUNTER 01
                </span>
                <span className="text-ink/45">14:32</span>
              </div>

              <div className="my-2.5 border-t border-dashed border-ink/25" />

              <div className="space-y-0.5 tabular-nums">
                <div className="flex items-baseline justify-between gap-3">
                  <span>
                    Organic Coffee <span className="text-ink/45">×2</span>
                  </span>
                  <span>760.00</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span>
                    Ceramic Mug <span className="text-ink/45">×1</span>
                  </span>
                  <span>349.00</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span>
                    Granola Bar <span className="text-ink/45">×3</span>
                  </span>
                  <span>270.00</span>
                </div>
              </div>

              <div className="my-2.5 border-t border-dashed border-ink/25" />

              <div className="flex items-baseline justify-between gap-3 text-[1.08em] font-semibold">
                <span>TOTAL</span>
                <span>₹1,379.00</span>
              </div>

              <div className="mt-4">
                <div className="rf-barcode" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 font-label text-[9px] uppercase tracking-[0.16em] text-paper/35">
          Open · Sell · Close · Repeat
        </p>
      </aside>

      {/* Sign-in panel */}
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:px-12 xl:px-20">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg text-[13px] font-semibold text-ink/60 transition hover:text-ink"
          >
            <ArrowLeft size={15} />
            Back to home
          </Link>

          <Link
            to="/"
            aria-label="RetailFlow home"
            className="flex items-center gap-2 lg:hidden"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-xs font-semibold text-paper">
              R
            </span>
            <span className="text-sm font-semibold tracking-[-0.02em]">
              RetailFlow
            </span>
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            <p className="flex items-center gap-2.5 font-label text-[10px] font-medium uppercase tracking-[0.2em] text-ink/45">
              <span aria-hidden="true" className="h-1.5 w-1.5 bg-indigo-700" />
              Sign in to RetailFlow
            </p>

            <h2 className="mt-4 text-[2.25rem] font-semibold leading-[1.02] tracking-[-0.04em] text-ink">
              Welcome back<span className="text-indigo-700">.</span>
            </h2>

            <p className="mt-2.5 text-sm leading-6 text-ink/55">
              Sign in to continue to your workspace.
            </p>

            <form
              onSubmit={handleSubmit}
              className="mt-8 rounded-2xl border border-ink/10 bg-paper-light p-6 shadow-[0_1px_0_rgba(22,23,19,0.03),0_24px_50px_-36px_rgba(22,23,19,0.45)] sm:p-7"
            >
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-600/25 bg-red-600/10 px-3.5 py-3 text-sm text-red-700"
                >
                  <CircleAlert size={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-5">
                <div>
                  <label htmlFor="username" className="rf-label">
                    Username
                  </label>

                  <input
                    id="username"
                    name="username"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="rf-input"
                    placeholder="Enter your username"
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="password" className="rf-label">
                    Password
                  </label>

                  <input
                    id="password"
                    name="password"
                    autoComplete="current-password"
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
              <div className="mt-4 rounded-2xl border border-indigo-700/20 bg-indigo-700/[0.06] p-5 shadow-[0_1px_0_rgba(22,23,19,0.03),0_24px_50px_-36px_rgba(22,23,19,0.45)] sm:p-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-700 text-paper-light">
                    <FlaskConical size={19} />
                  </div>

                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-label text-[10px] font-medium uppercase tracking-[0.18em] text-indigo-800/70">
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 bg-indigo-700"
                      />
                      Public sandbox
                    </p>

                    <p className="mt-1 text-sm font-semibold tracking-[-0.01em] text-ink">
                      Try the live demo
                    </p>

                    <p className="mt-0.5 text-xs leading-relaxed text-ink/55">
                      Full admin access to an empty retail workspace. Explore
                      checkout, returns, inventory, reports and settings. No
                      sample data is loaded; the owner clears the workspace
                      manually.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-ink/10 bg-paper-light px-3 py-2">
                    <p className="font-label text-[9px] font-medium uppercase tracking-[0.14em] text-ink/40">
                      Username
                    </p>

                    <p className="mt-0.5 truncate font-mono text-sm font-semibold text-ink">
                      {demoStatus.username}
                    </p>
                  </div>

                  <div className="rounded-xl border border-ink/10 bg-paper-light px-3 py-2">
                    <p className="font-label text-[9px] font-medium uppercase tracking-[0.14em] text-ink/40">
                      Password
                    </p>

                    <p className="mt-0.5 truncate font-mono text-sm font-semibold text-ink">
                      {demoStatus.password}
                    </p>
                  </div>
                </div>

                {!demoStatus.writesEnabled && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-900">
                    <ShieldAlert size={14} className="mt-0.5 shrink-0" />
                    Editing is paused by the administrator, but you can still
                    sign in and browse everything.
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={demoSubmitting}
                  className="rf-button-primary mt-4 w-full py-3"
                >
                  {demoSubmitting ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <ArrowRight size={16} />
                  )}

                  {demoSubmitting
                    ? "Opening the demo..."
                    : "Enter the demo workspace"}
                </button>

                <p className="mt-3 flex items-center justify-center gap-1.5 font-label text-[9px] uppercase tracking-[0.14em] text-ink/40">
                  <RefreshCw size={12} />
                  Manual reset only · No sign-up needed
                </p>
              </div>
            )}

            <p className="mt-6 flex items-center justify-between gap-4 font-label text-[9px] uppercase tracking-[0.14em] text-ink/40">
              <span>RetailFlow · Retail management</span>
              <span className="hidden sm:inline">Counter 01</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
