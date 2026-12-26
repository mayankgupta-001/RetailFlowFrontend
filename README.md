# RetailFlow Frontend

Web interface for **RetailFlow**, a retail point-of-sale, inventory, and reporting system. It is a single-page React application that talks to the [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) REST API.

| | |
|---|---|
| **Live app** | <https://retailflow-frontend-drab.vercel.app> |
| **Backend API** | <https://retailflowbackend.onrender.com> |
| **Backend repository** | <https://github.com/mayankgupta-001/RetailFlowBackend> |

## Contents

- [Features](#features)
- [Roles and routes](#roles-and-routes)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Deployment](#deployment)
- [Contributing](#contributing)

## Features

### Point of sale

- Search products or add them to the cart by barcode. Barcode entry works with keyboard-wedge scanners, manual typing, or a device camera (`html5-qrcode`; camera access needs HTTPS or `localhost` and browser permission).
- Barcode and shortcut workflow: printable keys are routed to the barcode field even when focus has drifted, `F2` refocuses the barcode box, `F4` completes the sale (or starts a fresh sale from the receipt view), and `Escape` clears the current scan/search state. Scan feedback uses short tones and vibration where supported, with a sound toggle.
- Cart supports quantity steps and line removal. Prices, stock checks, and totals are resolved by the backend at checkout.
- Choose one discount mode: a manual cart discount, or an active scheduled discount whose window includes the current time. The two cannot be combined.
- Payment methods: **Cash**, **UPI**, and **Card**.
- An idempotency key is derived from the cart, discount, and payment state, so retries and double submits return the original sale instead of charging twice.
- After checkout the receipt view offers printing and WhatsApp sharing, and the shared product catalogue refreshes stock immediately.

### Products and barcode labels

- Paginated catalogue (12 products per page) with text search, category chips, a low-stock banner, and out-of-stock / low-stock badges. Out-of-stock products cannot be added to the cart.
- Admins can add, edit, and delete products. Cashiers can browse, search, add to cart, and print barcode labels.
- Pricing fields: selling price is **GST-inclusive** (what the customer pays) with its selling GST rate. Admins also record a **GST-inclusive cost price**, a purchase GST rate, and whether input tax credit (ITC) is eligible; these are shown only to admins and are independent of the selling rate.
- Label printing: from **Products -> Print labels**, pick products and copies to open a print-ready barcode label sheet. Products also show their barcode image.

### Inventory (admin)

- Adjust stock with **Stock in**, **Stock out**, or a correction (`ADJUSTMENT`).
- Per-product inventory history is paginated (20 entries per page). It records manual adjustments plus automatic movements from checkout, voided sales, approved returns, and `DAMAGE` entries for returned goods that were not restocked.
- Shows a low-stock count and updates product stock and dashboard figures without a page reload.

### Discounts (admin)

- Create, edit, enable/disable, and delete scheduled discounts that are either a fixed amount or a percentage, with a start and end window.
- The admin list is paginated (20 per page).
- Checkout loads every discount and offers only those that are active and inside their current window.

### Invoices and returns

- **Invoices**: search by full or partial invoice number, view items, tax, and totals, reprint a receipt (marked as a duplicate), share the receipt on WhatsApp, and start a return request. Voided invoices and invoices with pending returns are flagged.
- **Return requests**: pick lines and quantities from an invoice, add an optional reason, choose a refund method (**Cash**, **UPI**, **Card**, or **Original method**), and leave **Restock** on unless the goods are damaged. Turning Restock off means the customer is still refunded, but stock is not increased and the returned cost stays an expense.
- A cashier's return is created as `PENDING`; stock and money move only after an admin approves it. A return created by an admin is approved immediately.
- **Returns queue (admin)**: filter by Pending / Approved / Rejected / All, search, paginate (10 per page), approve, reject with an optional reason, and print a credit note for approved returns. The sidebar shows a pending-return count badge.
- Voiding an eligible sale is done from **Sales Report** (admin only) and restores the stock it consumed.

### Reports and exports (admin)

- **Dashboard**: Today, Last 7 days, Last 30 days, and Last 90 days views with revenue and profit, payment mix, top products, busiest hours, returns and damaged goods, recent sales, category mix, inventory alerts, and active promotions.
- **Analytics**: 3, 6, or 12 month view with profit and margin, monthly revenue (GST-inclusive), payment mix, top products, and a product sales timeline. Export product performance as CSV for today, this month, or a custom range.
- **Sales Report**: today, this month, or custom window with totals, top products, and the invoice list. Void a sale, request a return, or export the sales CSV.
- **Returns Report**: refund summary, refunds by method and reason, returns by product, cashier, and day, return rate, and damaged cost. Export the full returns CSV for any status filter.
- **GST Report**: monthly or custom period with rate-wise breakup, HSN summary, and invoice register. Export each view as a UTF-8 CSV.
- CSV exports are RFC 4180 escaped and include a UTF-8 BOM so Excel and Sheets read currency and product names correctly.

### Users and settings (admin)

- **Users**: list existing accounts and create new `ADMIN` or `CASHIER` accounts.
- **Settings**: store shop name, address, phone, two-digit state code, and GSTIN. The GSTIN is validated in the form and by the backend. Store details appear on printed receipts and credit notes; settings also determine whether invoices are labelled as tax invoices.

### Authentication and session

- Username/password login returns a JWT. The token and user summary are stored in `localStorage` and sent as `Authorization: Bearer <token>`.
- Any `401` response clears the session and redirects to `/login`.
- Unauthenticated visitors see the public landing page and `/login`; unknown paths redirect appropriately.
- Frontend route guards and role-conditional navigation are convenience only. The backend remains the authority for every role and pricing rule.

## Roles and routes

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Landing page; signed-in users are redirected to `/dashboard` (admin) or `/products` (cashier) |
| `/login` | Public | Sign in |
| `/products` | Admin, Cashier | Product catalogue, search, cart; admins add/edit/delete; both roles print labels |
| `/checkout` | Admin, Cashier | Point of sale, barcode/camera scanning, discounts, checkout, receipt |
| `/invoices` | Admin, Cashier | Invoice lookup, reprint, WhatsApp share, return requests |
| `/dashboard` | Admin | Business overview |
| `/analytics` | Admin | Monthly profit, margin, product, and payment analytics |
| `/inventory` | Admin | Stock adjustments and inventory history |
| `/discounts` | Admin | Scheduled discount management |
| `/returns` | Admin | Return approval queue and credit notes |
| `/returns-report` | Admin | Refund and returns analytics |
| `/reports` | Admin | Sales report, voiding, CSV export |
| `/gst` | Admin | GST rate-wise, HSN, and invoice register reports |
| `/users` | Admin | Staff accounts |
| `/settings` | Admin | Store profile and GST details |

## Tech stack

| Technology | Used for |
|---|---|
| React 19 | UI and state |
| TypeScript ~6 | Type-safe application code |
| Vite 8 | Dev server and production build |
| Tailwind CSS 4 (`@tailwindcss/vite`) | Styling and responsive layout |
| React Router 7 | Client-side routing and route guards |
| lucide-react | Icons |
| html5-qrcode | Camera-based barcode scanning |
| Fetch API | Backend communication via a single API module |
| Custom SVG chart components | Dashboard and analytics charts (no chart library) |

## Getting started

### Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (required by Vite 8)
- npm
- Git
- A running RetailFlow backend, either locally at `http://localhost:8080` or a deployed API URL

### Install and run

```bash
git clone https://github.com/mayankgupta-001/RetailFlowFrontend.git
cd RetailFlowFrontend
npm install
```

Create a `.env` file in the project root:

```env
VITE_API_BASE_URL=http://localhost:8080
```

Start the development server:

```bash
npm run dev
```

Open <http://localhost:5173>. Sign in with the admin account seeded by the backend (`ADMIN_USERNAME` / `ADMIN_PASSWORD` in the backend environment) or any account an admin has created.

If the browser reports a CORS error, set the backend's `FRONTEND_URL` to the exact browser origin (for example `http://localhost:5173`, no trailing slash) and restart the backend. See the [backend setup guide](https://github.com/mayankgupta-001/RetailFlowBackend/blob/main/docs/SETUP.md) for the full backend configuration.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes | Base URL of the RetailFlow backend API, without a trailing slash. Use `http://localhost:8080` locally or `https://retailflowbackend.onrender.com` for the hosted API. |

Notes:

- `.env` is git-ignored. Do not commit local environment files or credentials.
- Vite embeds `VITE_` variables at dev-server start and at build time. Restart `npm run dev` or rebuild after changing them.
- Everything prefixed with `VITE_` is included in the browser bundle. Never put secrets, JWT signing keys, or database credentials in frontend environment variables.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server with hot reload |
| `npm run build` | Type-check with `tsc -b` and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint across the project |

`npm run build` is the required pre-PR check. `npm run lint` currently reports some pre-existing findings in untouched files; avoid introducing new ones.

## How it works

### API layer and auth flow

- All network calls go through `src/api.ts`. It prefixes requests with `VITE_API_BASE_URL` and attaches the bearer token from `src/auth/tokenStorage.ts`.
- `src/contexts/AuthContext.tsx` holds the signed-in user and role. `ProtectedRoute` enforces public/authenticated/admin access for routes; the sidebar hides admin sections from cashiers.
- Paginated endpoints are requested with `page` and `size`. Where a screen needs the full dataset (reports, active discounts), helpers walk every page and flatten the result.
- Checkout and return creation send an `Idempotency-Key` header so retries are safe.
- `store_settings` values are fetched for receipts and fall back to the app name if settings cannot be loaded.

### GST-inclusive pricing and ITC-aware margins

Selling prices and cost prices are both stored **GST-inclusive**. The frontend uses the same integer-paise math as the backend `GstCalculator` (in `src/utils/tax.ts` and `src/utils/margin.ts`) so dashboard, analytics, and exported totals agree with stored invoice splits:

```text
taxable = inclusive * 100 / (100 + rate)   (rounded half-up to paise)
tax     = inclusive - taxable
cgst    = tax / 2                          (rounded half-up to paise)
sgst    = tax - cgst
```

- A sale-level discount is apportioned across lines before tax is split.
- Printed receipts show a rate-wise GST summary rather than a CGST/SGST split.
- Cost basis depends on ITC eligibility:
  - **ITC eligible**: the input GST is recoverable, so cost of goods sold is the GST-exclusive portion of the line's GST-inclusive cost.
  - **ITC not eligible**: the full GST-inclusive cost is the expense.
- The ITC-aware split is applied to the line total, not per unit, so quantity cannot introduce rounding drift. Damaged (not restocked) returns keep their ITC-aware cost as an expense in analytics and the returns report.

### Receipts, WhatsApp, and labels

- Receipts and credit notes open a print-ready browser window; allowed pop-ups are required for printing. Receipt reprints are clearly marked as duplicates.
- WhatsApp sharing uses a `wa.me` click-to-chat link with the receipt text prefilled. No WhatsApp API or keys are involved. Indian 10-digit numbers get the `91` country code automatically; prefix a number with `+` to send to another country, and very large orders are condensed so the link stays usable.
- Barcode label printing opens a separate print window for the selected products and copy counts.

## Project structure

```text
src/
  api.ts                     # Fetch wrapper and all backend endpoints
  types.ts                   # Shared API request/response types
  App.tsx                    # Routes, role guards, shared product/cart state
  main.tsx                   # Application entry point
  index.css / App.css        # Global styles and Tailwind entry
  auth/
    tokenStorage.ts          # localStorage session helpers
  contexts/
    AuthContext.tsx          # Login, logout, current user and role
    ToastContext.tsx         # Toast notifications
  components/                # Sidebar, Topbar, forms, modals, scanner, charts
  pages/                     # Landing, Login, POS, inventory, reports, settings
  utils/
    tax.ts                   # GST-inclusive split math
    margin.ts                # ITC-aware cost basis and profit math
    returns.ts               # Net-of-refund sale and item helpers
    receipt.ts               # Printable receipt and credit note HTML
    whatsapp.ts              # wa.me receipt message builder
    barcodeLabels.ts         # Barcode label sheet generation
    csv.ts                   # CSV escaping, UTF-8 BOM download
    dashboard.ts             # Dashboard range and metric aggregation
    scanFeedback.ts          # Scanner beep/vibration feedback
public/                      # Static assets (favicon, icons)
vercel.json                  # SPA rewrite for Vercel
```

## Deployment

The frontend is deployed as a static Vite build on Vercel at <https://retailflow-frontend-drab.vercel.app>, talking to the backend on Render.

To deploy your own copy:

1. Import the repository into Vercel. Vercel detects Vite and uses build command `npm run build` with output directory `dist`.
2. Add the environment variable `VITE_API_BASE_URL` pointing to your backend URL (for example `https://retailflowbackend.onrender.com`) for the Production environment.
3. Deploy. `vercel.json` rewrites every path to `/index.html` so client-side routes such as `/checkout` or `/reports` work on direct load and refresh.
4. On the backend, allow the exact frontend origin through CORS (`FRONTEND_URL`, or `CORS_ALLOWED_ORIGIN_PATTERNS` for preview deployment URLs).

Because Vite embeds environment variables at build time, changing `VITE_API_BASE_URL` requires a redeploy. The hosted Render API may take a few seconds to respond on the first request after a period of inactivity.

## Contributing

- Open an issue or discuss larger changes before starting significant work.
- Work on a branch created from `main`, for example:

  ```bash
  git checkout -b feat/product-search
  ```

- Make focused changes that follow the existing component and utility patterns.
- Run `npm run build` and confirm it passes before opening a pull request.
- Open the pull request against `main` with a short summary, screenshots for UI changes, and notes about any backend changes the frontend depends on.

When reporting a bug, include steps to reproduce, expected and actual behavior, browser and operating system, and any relevant console or network errors. Do not paste passwords, JWTs, or other secrets.

## Related repositories

- [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) - Spring Boot API, PostgreSQL schema, Flyway migrations, and backend documentation (`docs/API.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`).
