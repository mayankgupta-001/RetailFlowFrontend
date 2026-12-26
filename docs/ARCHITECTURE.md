# Architecture

Implementation overview of RetailFlow Frontend: stack, structure, request flow, access control, and the shared GST and receipt utilities. For the feature walkthrough see [Features](FEATURES.md); for local setup see [Setup](SETUP.md).

## System context

```text
React SPA (this repository)
        |
        |  fetch + Authorization: Bearer <JWT>
        v
RetailFlow Backend REST API
        |
        v
PostgreSQL
```

The frontend is a static single-page application with no server runtime. All business rules - authentication, role checks, stock, pricing, discounts, return approval, and numbering - live in the backend. The UI focuses on workflows, validation feedback, and presentation.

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
    payments.ts              # Payment breakdown, split validation, net allocation
    receipt.ts               # Printable receipt and credit note HTML
    whatsapp.ts              # wa.me receipt message builder
    barcodeLabels.ts         # Barcode label sheet generation
    csv.ts                   # CSV escaping, UTF-8 BOM download
    dashboard.ts             # Dashboard range and metric aggregation
    scanFeedback.ts          # Scanner beep/vibration feedback
public/                      # Static assets (favicon, icons)
vercel.json                  # SPA rewrite for Vercel
```

## API layer and auth flow

- All network calls go through `src/api.ts`. It prefixes requests with `VITE_API_BASE_URL` and attaches the bearer token from `src/auth/tokenStorage.ts`.
- `src/contexts/AuthContext.tsx` holds the signed-in user and role. `ProtectedRoute` enforces public/authenticated/admin access for routes; the sidebar hides admin sections from cashiers. The route map is listed in [Features](FEATURES.md#roles-and-routes).
- Paginated endpoints are requested with `page` and `size`. Where a screen needs the full dataset (reports, active discounts), helpers walk every page and flatten the result.
- Checkout and return creation send an `Idempotency-Key` header so retries are safe. Split-payment checkouts send a `payments` array of `{ method, amount }` entries and include the sorted payment state in the client fingerprint; single-payment checkouts keep sending the legacy `paymentMethod` field.
- `store_settings` values are fetched for receipts and fall back to the app name if settings cannot be loaded.

## Shared state

- `App.tsx` owns the authenticated shell, the shared product catalogue, and the cart. Product reloads are triggered after adds/edits/deletes and after stock-changing actions (checkout, void, inventory adjustments, approved returns) so catalogue, low-stock banners, and dashboard figures stay in sync.
- A paginated products page refetches its current page when the shared catalogue version changes, while the full catalogue still powers category chips, low-stock counts, and label selection.
- Toasts are provided globally through `ToastContext`.

## GST-inclusive pricing and ITC-aware margins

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

## Receipts, WhatsApp, and labels

- Receipts and credit notes open a print-ready browser window generated as HTML in `src/utils/receipt.ts`; allowed pop-ups are required for printing. Receipts fall back to the app name if store settings cannot be loaded, and reprints are clearly marked as duplicates. The invoice header reads "Tax Invoice" only when the sale has a tax breakup and the store is GST-registered. Single payments print one method pill; split payments print each method and amount. The on-screen receipt shows the same breakdown.
- WhatsApp sharing uses a `wa.me` click-to-chat link with the receipt text prefilled (`src/utils/whatsapp.ts`). No WhatsApp API or keys are involved. Indian 10-digit numbers get the `91` country code automatically; prefix a number with `+` to send to another country, and very large orders are condensed so the link stays usable. Split payments list each method and amount in the footer, and legacy responses without payment rows fall back to `paymentMethod`.
- Barcode label printing (`src/utils/barcodeLabels.ts`) opens a separate print window for the selected products and copy counts.

## Reporting utilities

- `src/utils/returns.ts` computes net-of-refund quantities, taxable values, and totals from sale and return snapshots; reports and analytics build on those helpers instead of re-deriving refund math.
- `src/utils/payments.ts` normalises sale payment rows and the nullable legacy `paymentMethod` summary into method/amount breakdowns for receipts, WhatsApp, reports, and CSV exports. `getSalePayments` synthesises one display row from `paymentMethod` when older responses have no stored rows, and `allocateSalePayments` distributes a sale's net-of-refund total proportionally across its recorded entries for dashboard and analytics payment mix. Split-entry grouping and validation (positive amounts, at most two decimals, exact paise sum) live in the same module.
- `src/utils/csv.ts` handles RFC 4180 escaping and UTF-8 BOM downloads so spreadsheet apps parse product names and currency correctly.
- All report exports are assembled client-side from the API's paginated or full-window responses.
