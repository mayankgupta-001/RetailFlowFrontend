import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Menu, X } from "lucide-react";

const tickerItems = [
  "Billing & checkout",
  "Live stock",
  "Scheduled offers",
  "Easy returns",
  "GST reports",
  "Cashier roles",
];

const capabilities = [
  {
    title: "Billing & checkout",
    tag: "Barcode + receipts",
    description:
      "Scan a barcode or add an item, pick cash, UPI or card, and hand over a clean receipt. Fast enough for a lunch rush.",
  },
  {
    title: "Inventory that keeps up",
    tag: "Low-stock alerts",
    description:
      "Every sale, return and adjustment updates your stock on the spot, so you see what needs reordering before it runs out.",
  },
  {
    title: "Offers without the spreadsheet",
    tag: "Scheduled discounts",
    description:
      "Set a discount on a product or a whole category, choose when it runs, and let checkout apply the right price for you.",
  },
  {
    title: "Returns that stay tidy",
    tag: "Invoice-linked",
    description:
      "Find the original bill, put items back on the shelf and record the refund — without breaking your sales numbers.",
  },
  {
    title: "Reports you can actually read",
    tag: "CSV export",
    description:
      "Sales, profit, GST and returns for any stretch of time, laid out clearly and ready to download when you need them.",
  },
  {
    title: "One workspace, two views",
    tag: "Admin + cashier",
    description:
      "Admins get the full picture. Cashiers get a calm, focused checkout screen. Everyone sees only what their role needs.",
  },
];

const dayStages = [
  {
    time: "08:55",
    label: "OPEN",
    title: "Start with a clean slate.",
    description:
      "Your catalogue, prices and opening stock are already in place. Admins sign in to the full workspace; cashiers go straight to checkout.",
  },
  {
    time: "13:20",
    label: "SELL",
    title: "Keep the queue moving.",
    description:
      "Scan, apply the right offer, take cash, UPI or card. The receipt is ready before the bag is.",
  },
  {
    time: "21:10",
    label: "CLOSE",
    title: "Leave with the numbers.",
    description:
      "Check the day's sales, catch low stock before tomorrow, and pull a GST or returns report when you need it.",
  },
];

const reportFeatures = [
  {
    title: "Sales & profit",
    description:
      "Revenue, cost and margin side by side for any date range.",
  },
  {
    title: "GST summary",
    description:
      "Tax collected, clearly broken down and ready for filing.",
  },
  {
    title: "Returns & products",
    description:
      "What's moving, what's coming back, and which category earns its shelf. Export any view to CSV.",
  },
];

const reportBars = [44, 58, 51, 68, 62, 80, 71, 87, 76, 92, 84, 98];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen overflow-x-hidden bg-paper font-body text-ink antialiased selection:bg-indigo-700 selection:text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-paper"
      >
        Skip to content
      </a>

      {/* ---------- Header ---------- */}
      <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
          <Link
            to="/"
            aria-label="RetailFlow home"
            className="group flex items-center gap-2.5 rounded-md"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-sm font-semibold text-paper transition-colors group-hover:bg-indigo-700">
              R
            </span>
            <span className="text-[17px] font-semibold tracking-[-0.02em]">
              RetailFlow
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 md:flex"
          >
            <a
              href="#product"
              className="text-[13px] font-medium text-ink/65 transition hover:text-ink"
            >
              Product
            </a>
            <a
              href="#day"
              className="text-[13px] font-medium text-ink/65 transition hover:text-ink"
            >
              How it works
            </a>
            <a
              href="#reports"
              className="text-[13px] font-medium text-ink/65 transition hover:text-ink"
            >
              Reports
            </a>
          </nav>

          <div className="hidden md:block">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink/20 px-4 py-2 text-[13px] font-semibold text-ink transition hover:border-ink hover:bg-paper-light"
            >
              Sign in
              <ArrowRight size={14} />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-nav"
            aria-label={
              menuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-ink/20 text-ink transition hover:bg-paper-light md:hidden"
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {menuOpen && (
          <div
            id="landing-mobile-nav"
            className="border-t border-ink/10 bg-paper px-5 pb-5 pt-3 sm:px-8 md:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col">
              <a
                href="#product"
                onClick={() => setMenuOpen(false)}
                className="rounded-md px-1 py-3 text-sm font-medium text-ink/75 transition hover:text-ink"
              >
                Product
              </a>
              <a
                href="#day"
                onClick={() => setMenuOpen(false)}
                className="rounded-md px-1 py-3 text-sm font-medium text-ink/75 transition hover:text-ink"
              >
                How it works
              </a>
              <a
                href="#reports"
                onClick={() => setMenuOpen(false)}
                className="rounded-md px-1 py-3 text-sm font-medium text-ink/75 transition hover:text-ink"
              >
                Reports
              </a>
            </nav>

            <Link
              to="/login"
              onClick={() => setMenuOpen(false)}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-semibold text-paper transition hover:bg-indigo-700"
            >
              Sign in to RetailFlow
              <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </header>

      <main id="main-content">
        {/* ---------- Hero ---------- */}
        <section className="relative">
          <div className="mx-auto grid max-w-[1320px] items-center gap-14 px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[1.04fr_0.96fr] lg:gap-8 lg:px-10 lg:pb-24 lg:pt-20">
            <div className="relative z-10 max-w-[650px]">
              <p className="flex items-center gap-2.5 font-label text-[10px] font-medium uppercase tracking-[0.2em] text-ink/50 sm:text-[11px]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 bg-indigo-700"
                />
                Retail management, minus the mess
              </p>

              <h1 className="mt-5 text-[2.75rem] font-semibold leading-[0.98] tracking-[-0.045em] text-ink sm:text-6xl lg:text-[4.55rem] xl:text-[5rem]">
                Less back office.
                <span className="mt-1 block font-display text-[1.14em] font-normal italic leading-[0.9] tracking-[-0.025em] text-indigo-700">
                  More shop floor.
                </span>
              </h1>

              <p className="mt-7 max-w-[35rem] text-[17px] leading-[1.65] text-ink/70 sm:text-lg">
                RetailFlow puts billing, stock, offers, returns and reports on
                one screen — so your counter keeps moving and your books stay
                straight.
              </p>

              <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-5 py-3 text-sm font-semibold text-white shadow-[0_1px_0_rgba(21,23,19,0.16)] transition hover:bg-indigo-800 active:translate-y-px"
                >
                  Sign in to your workspace
                  <ArrowRight size={16} />
                </Link>

                <a
                  href="#product"
                  className="group inline-flex items-center gap-2 border-b border-ink/25 pb-1 text-sm font-semibold text-ink transition hover:border-ink"
                >
                  See what&apos;s inside
                  <ArrowDown
                    size={15}
                    className="text-ink/50 transition group-hover:translate-y-0.5 group-hover:text-ink"
                  />
                </a>
              </div>

              <p className="mt-6 text-[13px] text-ink/50">
                For independent shops, single counters and growing teams.
              </p>
            </div>

            {/* Paper collage: receipt, dotted panel and a shelf tag */}
            <div className="relative mx-auto h-[470px] w-full max-w-[420px] sm:h-[560px] sm:max-w-[460px] lg:mt-0 lg:max-w-[470px]">
              <div
                aria-hidden="true"
                className="absolute right-0 top-10 h-[calc(100%-5rem)] w-[72%] rotate-[1.5deg] overflow-hidden rounded-[2rem] bg-indigo-700 ring-1 ring-inset ring-white/15"
              >
                <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.24)_1.2px,transparent_1.2px)] bg-[size:14px_14px]" />
              </div>

              <div className="absolute left-0 top-0 z-10 w-[76%] max-w-[310px] -rotate-[2.5deg] drop-shadow-[0_24px_22px_rgba(21,23,19,0.18)]">
                <div className="rf-receipt bg-paper-light px-5 pb-10 pt-6 font-label text-[10px] leading-[1.85] text-ink sm:px-6 sm:text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium tracking-[0.12em]">
                      RETAILFLOW
                    </span>
                    <span className="text-ink/45">COUNTER 01</span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2 text-ink/45">
                    <span>BILL 1048</span>
                    <span>14:32</span>
                  </div>

                  <div className="my-3 border-t border-dashed border-ink/25" />

                  <div className="space-y-1 tabular-nums">
                    <div className="flex items-baseline justify-between gap-3">
                      <span>
                        Organic Coffee{" "}
                        <span className="text-ink/45">×2</span>
                      </span>
                      <span>760.00</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <span>
                        Ceramic Mug{" "}
                        <span className="text-ink/45">×1</span>
                      </span>
                      <span>349.00</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <span>
                        Granola Bar{" "}
                        <span className="text-ink/45">×3</span>
                      </span>
                      <span>270.00</span>
                    </div>
                  </div>

                  <div className="my-3 border-t border-dashed border-ink/25" />

                  <div className="space-y-1 tabular-nums">
                    <div className="flex items-baseline justify-between gap-3 text-ink/60">
                      <span>Subtotal</span>
                      <span>1,379.00</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 text-indigo-700">
                      <span>Discount · 10%</span>
                      <span>−138.00</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-3 border-t border-ink/20 pt-1.5 text-[1.12em] font-semibold">
                      <span>TOTAL</span>
                      <span>₹1,241.00</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3 text-[0.92em] text-ink/50">
                    <span>PAID VIA UPI</span>
                    <span>THANK YOU</span>
                  </div>

                  <div className="mt-4">
                    <div className="rf-barcode" aria-hidden="true" />
                    <p className="mt-1 text-center text-[9px] tracking-[0.28em] text-ink/55">
                      1048 0426 0038
                    </p>
                  </div>
                </div>
              </div>

              <div className="absolute bottom-1 right-0 z-20 w-[48%] max-w-[205px] rotate-[3.5deg] rounded-xl border border-ink/15 bg-ochre p-4 text-ink shadow-[5px_5px_0_0_#161713] sm:bottom-2 sm:p-5">
                <div className="flex items-center justify-between gap-2 font-label text-[8px] font-medium uppercase tracking-[0.14em] text-ink/60 sm:text-[9px]">
                  <span>Shelf note</span>
                  <span>A-12</span>
                </div>

                <p className="mt-2 text-[15px] font-semibold leading-tight tracking-[-0.02em] sm:text-lg">
                  Organic Coffee
                </p>
                <p className="mt-0.5 font-label text-[9px] text-ink/60">
                  250g · house blend
                </p>

                <div className="mt-4 flex items-end justify-between gap-2 border-t border-ink/20 pt-3">
                  <span className="font-display text-4xl italic leading-none sm:text-5xl">
                    24
                  </span>
                  <span className="pb-0.5 text-right font-label text-[8px] uppercase leading-relaxed tracking-[0.1em] text-ink/60 sm:text-[9px]">
                    on the
                    <br />
                    shelf
                  </span>
                </div>

                <p className="mt-3 font-label text-[8px] uppercase tracking-[0.1em] text-ink/55 sm:text-[9px]">
                  Updates with every sale
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Capability ticker ---------- */}
        <div className="border-y border-ink/15 bg-paper-warm">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 py-3.5 font-label text-[10px] font-medium uppercase tracking-[0.18em] text-ink/55 sm:gap-x-9 sm:px-8 lg:px-10">
            {tickerItems.map((item, index) => (
              <span
                key={item}
                className="inline-flex items-center gap-6 sm:gap-9"
              >
                {item}
                {index < tickerItems.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rotate-45 bg-ink/30"
                  />
                )}
              </span>
            ))}
          </div>
        </div>

        {/* ---------- Product index ---------- */}
        <section
          id="product"
          className="scroll-mt-20 py-20 sm:py-24 lg:py-28"
        >
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-10">
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-end lg:gap-16">
              <div>
                <p className="font-label text-[10px] font-medium uppercase tracking-[0.2em] text-ink/50">
                  01 / What&apos;s inside
                </p>
                <h2 className="mt-4 max-w-lg text-[2.15rem] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[2.75rem]">
                  The whole shop,{" "}
                  <span className="font-display text-[1.16em] font-normal italic leading-[0.9] text-indigo-700">
                    on the same page.
                  </span>
                </h2>
              </div>

              <p className="max-w-xl text-[15px] leading-7 text-ink/65 lg:justify-self-end lg:pb-1">
                No syncing between apps and no second spreadsheet at closing
                time. Every part of RetailFlow reads from the same records, so
                a sale at the counter is already reflected in stock and
                reports.
              </p>
            </div>

            <div className="mt-12 border-t border-ink/20 sm:mt-16">
              {capabilities.map((item, index) => (
                <article
                  key={item.title}
                  className="group grid gap-x-6 gap-y-2 border-b border-ink/15 py-6 sm:py-7 md:grid-cols-[48px_240px_1fr]"
                >
                  <span className="pt-1.5 font-label text-[11px] font-medium tracking-[0.12em] text-ink/35">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <div>
                    <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-ink transition-colors group-hover:text-indigo-700">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 font-label text-[9px] font-medium uppercase tracking-[0.14em] text-ink/40">
                      {item.tag}
                    </p>
                  </div>

                  <p className="max-w-2xl text-[15px] leading-7 text-ink/65">
                    {item.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- A day with RetailFlow ---------- */}
        <section
          id="day"
          className="scroll-mt-20 bg-ink py-20 text-paper sm:py-24 lg:py-28"
        >
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-10">
            <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-end lg:gap-16">
              <div>
                <p className="font-label text-[10px] font-medium uppercase tracking-[0.2em] text-ochre">
                  02 / A day with RetailFlow
                </p>
                <h2 className="mt-4 text-[2.4rem] font-semibold leading-[1.02] tracking-[-0.04em] text-paper sm:text-5xl lg:text-[3.5rem]">
                  Open. Sell. Close.{" "}
                  <span className="font-display text-[1.12em] font-normal italic leading-[0.9] text-ochre">
                    Repeat.
                  </span>
                </h2>
              </div>

              <p className="max-w-md text-[15px] leading-7 text-paper/60 lg:justify-self-end lg:pb-1.5">
                Good shop software follows the day you already have. Here is
                where RetailFlow fits in — without adding another routine to
                remember.
              </p>
            </div>

            <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8 lg:mt-20 lg:gap-12">
              {dayStages.map((stage) => (
                <div
                  key={stage.time}
                  className="border-t border-paper/20 pt-6"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-label text-[11px] font-medium tracking-[0.16em] text-ochre">
                      {stage.time} / {stage.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-ochre"
                    />
                  </div>

                  <h3 className="mt-5 text-[22px] font-medium tracking-[-0.025em] text-paper sm:text-2xl">
                    {stage.title}
                  </h3>
                  <p className="mt-3 text-[15px] leading-7 text-paper/60">
                    {stage.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-14 border-t border-paper/15 pt-7 lg:mt-20">
              <Link
                to="/login"
                className="group inline-flex items-center gap-2 text-sm font-semibold text-paper transition hover:text-ochre"
              >
                Sign in and start your day
                <ArrowRight
                  size={16}
                  className="transition group-hover:translate-x-1"
                />
              </Link>
            </div>
          </div>
        </section>

        {/* ---------- Reports ---------- */}
        <section
          id="reports"
          className="scroll-mt-20 py-20 sm:py-24 lg:py-28"
        >
          <div className="mx-auto grid max-w-[1320px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-20 lg:px-10">
            {/* Report sheet */}
            <div className="relative mx-auto w-full max-w-[520px] lg:mx-0">
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute -left-4 top-5 h-full w-full rounded-lg border border-ink/15 bg-paper-warm"
                />

                <div className="relative rounded-lg border border-ink/15 bg-paper-light p-5 shadow-[8px_8px_0_0_rgba(21,23,19,0.07)] sm:p-7">
                  <div className="flex items-start justify-between gap-4 border-b border-ink/15 pb-4">
                    <div>
                      <p className="font-label text-[10px] font-medium uppercase tracking-[0.16em] text-ink/45">
                        Sales report
                      </p>
                      <p className="mt-1 font-label text-[10px] text-ink/35">
                        01–30 April
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink font-label text-[10px] font-semibold text-paper">
                        R
                      </span>
                      <span className="hidden font-label text-[9px] uppercase tracking-[0.12em] text-ink/40 sm:inline">
                        RetailFlow
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="font-label text-[9px] font-medium uppercase tracking-[0.14em] text-ink/45">
                        Net sales
                      </p>
                      <p className="mt-1 text-[2rem] font-semibold tracking-[-0.035em] text-ink sm:text-[2.4rem]">
                        ₹4,82,300
                      </p>
                    </div>

                    <div className="pb-1 text-right">
                      <p className="font-label text-[10px] font-medium text-indigo-700">
                        +14.2%
                      </p>
                      <p className="mt-0.5 font-label text-[9px] uppercase tracking-[0.1em] text-ink/40">
                        vs last month
                      </p>
                    </div>
                  </div>

                  <div className="relative mt-6 flex h-36 items-end gap-1.5 border-b border-ink/15 sm:gap-2">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-ink/10"
                    />
                    {reportBars.map((height, index) => (
                      <div
                        key={index}
                        className="relative z-10 flex h-full flex-1 items-end"
                      >
                        <div
                          style={{ height: `${height}%` }}
                          className={`w-full rounded-t-[2px] ${
                            index === 7
                              ? "bg-ochre"
                              : index === 10
                                ? "bg-indigo-700"
                                : "bg-ink/10"
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 flex items-center justify-between font-label text-[8px] uppercase tracking-[0.08em] text-ink/35">
                    <span>Week 1</span>
                    <span>Week 2</span>
                    <span>Week 3</span>
                    <span>Week 4</span>
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-4 border-t border-ink/15 pt-5">
                    {[
                      { label: "Gross profit", value: "₹1,36,420" },
                      { label: "GST collected", value: "₹36,840" },
                      { label: "Returns", value: "1.8%" },
                    ].map((metric) => (
                      <div key={metric.label}>
                        <p className="font-label text-[8px] font-medium uppercase tracking-[0.1em] text-ink/40">
                          {metric.label}
                        </p>
                        <p className="mt-1 text-[13px] font-semibold tabular-nums tracking-[-0.01em] text-ink sm:text-sm">
                          {metric.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 font-label text-[8px] uppercase tracking-[0.12em] text-ink/35">
                    <span>Generated at close of day</span>
                    <span>Page 01</span>
                  </div>
                </div>

                <span className="absolute -top-3.5 right-4 rotate-[4deg] rounded-md border border-ink/15 bg-ochre px-3 py-1.5 font-label text-[9px] font-medium uppercase tracking-[0.14em] text-ink shadow-[3px_3px_0_0_#161713] sm:-top-4 sm:right-6 sm:text-[10px]">
                  CSV ready
                </span>
              </div>
            </div>

            {/* Reports copy */}
            <div>
              <p className="font-label text-[10px] font-medium uppercase tracking-[0.2em] text-ink/50">
                03 / Reports
              </p>
              <h2 className="mt-4 max-w-lg text-[2.15rem] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[2.75rem]">
                Close the month{" "}
                <span className="font-display text-[1.16em] font-normal italic leading-[0.9] text-indigo-700">
                  without chasing it.
                </span>
              </h2>

              <p className="mt-5 max-w-lg text-[15px] leading-7 text-ink/65">
                Sales, profit, tax and returns are recorded as you trade. When
                you need the picture, it&apos;s waiting — pick a date range,
                read the numbers, and export if you need to.
              </p>

              <div className="mt-8 border-t border-ink/20">
                {reportFeatures.map((feature) => (
                  <div
                    key={feature.title}
                    className="grid gap-1 border-b border-ink/15 py-4 sm:grid-cols-[170px_1fr] sm:gap-6"
                  >
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                      {feature.title}
                    </h3>
                    <p className="text-sm leading-6 text-ink/60">
                      {feature.description}
                    </p>
                  </div>
                ))}
              </div>

              <Link
                to="/login"
                className="group mt-8 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 transition hover:text-indigo-900"
              >
                Sign in to open your reports
                <ArrowRight
                  size={16}
                  className="transition group-hover:translate-x-1"
                />
              </Link>
            </div>
          </div>
        </section>

        {/* ---------- Closing call to action ---------- */}
        <section className="bg-indigo-700 text-white">
          <div className="mx-auto grid max-w-[1320px] gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.25fr_0.75fr] lg:items-end lg:gap-16 lg:px-10 lg:py-24">
            <div>
              <p className="font-label text-[10px] font-medium uppercase tracking-[0.2em] text-indigo-200">
                Ready when you are
              </p>
              <h2 className="mt-4 max-w-2xl text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.04em] text-white sm:text-5xl lg:text-[3.75rem]">
                Bring it all into{" "}
                <span className="font-display text-[1.12em] font-normal italic leading-[0.9] text-[#f3d79a]">
                  one flow.
                </span>
              </h2>
            </div>

            <div className="lg:justify-self-end">
              <p className="max-w-sm text-[15px] leading-7 text-indigo-100/85">
                Sign in to pick up where you left off. Products, stock, sales
                and reports are waiting in your workspace.
              </p>

              <Link
                to="/login"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-paper px-5 py-3 text-sm font-semibold text-ink transition hover:bg-white active:translate-y-px"
              >
                Sign in to RetailFlow
                <ArrowRight size={16} />
              </Link>

              <p className="mt-3 font-label text-[9px] uppercase tracking-[0.14em] text-indigo-200/75">
                Use your existing store account
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-ink/15 bg-paper">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-xs font-semibold text-paper">
              R
            </span>
            <div>
              <p className="text-sm font-semibold tracking-[-0.01em]">
                RetailFlow
              </p>
              <p className="text-[11px] text-ink/45">
                Shop software that stays out of the way.
              </p>
            </div>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] font-medium text-ink/55"
          >
            <a href="#product" className="transition hover:text-ink">
              Product
            </a>
            <a href="#day" className="transition hover:text-ink">
              How it works
            </a>
            <a href="#reports" className="transition hover:text-ink">
              Reports
            </a>
            <Link to="/login" className="transition hover:text-ink">
              Sign in
            </Link>
          </nav>

          <p className="font-label text-[9px] uppercase tracking-[0.12em] text-ink/40">
            © {new Date().getFullYear()} RetailFlow
          </p>
        </div>
      </footer>
    </div>
  );
}
