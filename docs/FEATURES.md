# Features and Access

User-facing feature guide for RetailFlow Frontend. For setup see [Setup](SETUP.md); for implementation details see [Architecture](ARCHITECTURE.md).

## Point of sale

- Search products or add them to the cart by barcode. Barcode entry works with keyboard-wedge scanners, manual typing, or a device camera (`html5-qrcode`; camera access needs HTTPS or `localhost` and browser permission).
- Barcode and shortcut workflow: printable keys are routed to the barcode field even when focus has drifted, `F2` refocuses the barcode box, `F4` completes the sale (or starts a fresh sale from the receipt view), and `Escape` clears the current scan/search state. Scan feedback uses short tones and vibration where supported, with a sound toggle.
- Cart supports quantity steps and line removal. Prices, stock checks, and totals are resolved by the backend at checkout.
- Choose one discount mode: a manual cart discount, or an active scheduled discount whose window includes the current time. The two cannot be combined.
- Payment methods: **Cash**, **UPI**, and **Card**. **Single** keeps one-tap payment. **Split** opens amount entries that start with two rows (the current method plus the next unused one) and can add or remove rows, so a sale can be paid partly by cash, partly by UPI or card. Every split amount must be positive with at most two decimal places and the amounts must add up exactly to the final total after discount and GST. Inline feedback shows the remaining or overpaid amount, and the backend re-validates the split.
- An idempotency key is derived from the cart, discount, and payment state, so retries and double submits return the original sale instead of charging twice. Split entries are canonicalised by method and amount, so reordering the same tenders still replays the original sale, while changing the split creates a new key.
- After checkout the receipt view shows the payment breakdown (each method and amount for split sales), offers printing and WhatsApp sharing, and the shared product catalogue refreshes stock immediately.

## Products and barcode labels

- Paginated catalogue (12 products per page) with text search, category chips, a low-stock banner, and out-of-stock / low-stock badges. Out-of-stock products cannot be added to the cart.
- Admins can add, edit, and delete products. Cashiers can browse, search, add to cart, and print barcode labels.
- Pricing fields: selling price is **GST-inclusive** (what the customer pays) with its selling GST rate. Admins also record a **GST-inclusive cost price**, a purchase GST rate, and whether input tax credit (ITC) is eligible; these are shown only to admins and are independent of the selling rate.
- Label printing: from **Products -> Print labels**, pick products and copies to open a print-ready barcode label sheet. Products also show their barcode image.

## Inventory (admin)

- Adjust stock with **Stock in**, **Stock out**, or a correction (`ADJUSTMENT`).
- Per-product inventory history is paginated (20 entries per page). It records manual adjustments plus automatic movements from checkout, voided sales, approved returns, and `DAMAGE` entries for returned goods that were not restocked.
- Shows a low-stock count and updates product stock and dashboard figures without a page reload.

## Discounts (admin)

- Create, edit, enable/disable, and delete scheduled discounts that are either a fixed amount or a percentage, with a start and end window.
- The admin list is paginated (20 per page).
- Checkout loads every discount and offers only those that are active and inside their current window.

## Invoices and returns

- **Invoices**: search by full or partial invoice number, view items, payment breakdown, tax, and totals, reprint a receipt (marked as a duplicate), share the receipt on WhatsApp, and start a return request. Split payments are shown with each method and amount, including in printed receipts and WhatsApp messages. Voided invoices and invoices with pending returns are flagged.
- **Return requests**: pick lines and quantities from an invoice, add an optional reason, choose a refund method (**Cash**, **UPI**, **Card**, or **Original method**), and leave **Restock** on unless the goods are damaged. **Original method** is offered only when the sale has a single summary payment method; split sales have no single original method. Turning Restock off means the customer is still refunded, but stock is not increased and the returned cost stays an expense.
- A cashier's return is created as `PENDING`; stock and money move only after an admin approves it. A return created by an admin is approved immediately.
- **Returns queue (admin)**: filter by Pending / Approved / Rejected / All, search, paginate (10 per page), approve, reject with an optional reason, and print a credit note for approved returns. The sidebar shows a pending-return count badge.
- Voiding an eligible sale is done from **Sales Report** (admin only) and restores the stock it consumed.

## Reports and exports (admin)

- **Dashboard**: Today, Last 7 days, Last 30 days, and Last 90 days views with revenue and profit, payment mix, top products, busiest hours, returns and damaged goods, recent sales, category mix, inventory alerts, and active promotions. Recent sales show split payment breakdowns.
- **Analytics**: 3, 6, or 12 month view with profit and margin, monthly revenue (GST-inclusive), payment mix, top products, and a product sales timeline. Export product performance as CSV for today, this month, or a custom range.
- **Sales Report**: today, this month, or custom window with totals, top products, and the invoice list. Void a sale, request a return, or export the sales CSV.
- **Returns Report**: refund summary, refunds by method and reason, returns by product, cashier, and day, return rate, and damaged cost. Export the full returns CSV for any status filter.
- **GST Report**: monthly or custom period with rate-wise breakup, HSN summary, and invoice register. Export each view as a UTF-8 CSV.
- Payment reporting accounts for splits: sale detail rows and CSV exports include each method and amount, and dashboard/analytics payment mix allocates a split sale's net total proportionally across its recorded payment entries so method totals still reconcile with net revenue. Sales recorded before payment rows existed fall back to the legacy single `paymentMethod` field.
- CSV exports are RFC 4180 escaped and include a UTF-8 BOM so Excel and Sheets read currency and product names correctly.

## Users and settings (admin)

- **Users**: list existing accounts, create new `ADMIN` or `CASHIER` accounts, and edit an existing account's username, role, and optional password (leave the password blank to keep the current one). Editing your own username or role signs you out so you can sign in again with the updated details; changing only your own password keeps you signed in.
- **Settings**: store shop name, address, phone, two-digit state code, and GSTIN. The GSTIN is validated in the form and by the backend. Store details appear on printed receipts and credit notes; settings also determine whether invoices are labelled as tax invoices.

## Demo workspace (opt-in)

- Demo UI appears only when the backend reports `enabled: true` from `GET /api/demo/status`. With demo mode off, the login page and workspace look and behave like a normal deployment.
- **Login page**: a demo login card shows the advertised demo credentials and a one-tap sign-in button. It states that the workspace starts empty with no sample data and that only the owner clears it manually. A demo account that cannot sign in falls back to the normal form with an explanation.
- **Demo banner**: shown at the top of every signed-in page. It explains that visitor changes are editable unless paused, that no data resets automatically, and that the owner clears the workspace manually. When writes are paused the banner turns amber and explains that creating, editing, and deleting are disabled server-side for non-owner accounts.
- **Owner controls**: for the owner account (`canManage: true`), the banner offers **Pause editing / Resume editing** and **Reset data**. Reset asks for confirmation, warns that all products, sales, payments, returns, discounts, store settings, and visitor accounts are permanently deleted, and notes that no sample data is created afterwards. After a reset the page reloads to show the empty workspace, and the toast reports the removed product and sale counts.
- **Visitors** see the banner but not the owner controls. They can browse when paused, while every mutating request is rejected by the backend. The demo account is an `ADMIN` for exploration but cannot pause or reset.
- There is no reset countdown, interval, or automatic reset of any kind in the UI; all resets are manual and owner-triggered.

## Authentication and session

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
