# RetailFlow Frontend

Web interface for **RetailFlow**, a retail point-of-sale, inventory, and reporting system. It is a single-page React application that talks to the [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) REST API.

| | |
|---|---|
| **Live app** | <https://retailflow-frontend-drab.vercel.app> |
| **Backend API** | <https://retailflowbackend.onrender.com> |
| **Backend repository** | <https://github.com/mayankgupta-001/RetailFlowBackend> |

## Highlights

- **Point of sale** - barcode scanning with keyboard-wedge scanners or a camera, cart, manual or scheduled discounts, Cash/UPI/Card payments, idempotent checkout, printed receipts, and WhatsApp sharing.
- **Products and labels** - paginated catalogue, search and category filters, low-stock alerts, barcode label sheets, GST-inclusive selling and cost prices with purchase GST rate and ITC eligibility.
- **Inventory and discounts** - stock in/out/corrections with movement history; scheduled fixed or percentage discounts with active windows.
- **Invoices and returns** - invoice lookup, duplicate-marked reprints, WhatsApp sharing, approval-based return requests, credit notes, and damaged-goods handling.
- **Reports** - dashboard, analytics, sales, returns, and GST reports with UTF-8 CSV exports.
- **Access control** - JWT login with `ADMIN` and `CASHIER` roles; the backend remains the authority for every permission and business rule.

## Tech stack

| Area | Choice |
|---|---|
| UI | React 19, TypeScript ~6 |
| Build | Vite 8 |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) |
| Routing | React Router 7 |
| Scanning | html5-qrcode (camera), keyboard-wedge input |
| Icons and charts | lucide-react, custom SVG chart components |
| API | Fetch API via a single API module, JWT bearer tokens |

## Quick start

Requirements: Node.js `^20.19.0` or `>=22.12.0`, npm, and a running RetailFlow backend.

```bash
git clone https://github.com/mayankgupta-001/RetailFlowFrontend.git
cd RetailFlowFrontend
npm install
```

Create a `.env` file:

```env
VITE_API_BASE_URL=http://localhost:8080
```

Start the development server:

```bash
npm run dev
```

Open <http://localhost:5173> and sign in with the backend admin account (`ADMIN_USERNAME` / `ADMIN_PASSWORD`) or an admin-created user. See [Setup](docs/SETUP.md) for details and troubleshooting.

## Documentation

| Guide | What it covers |
|---|---|
| [Setup](docs/SETUP.md) | Prerequisites, environment variables, scripts, local run, troubleshooting |
| [Features](docs/FEATURES.md) | Feature guide by workflow, roles, and route access |
| [Architecture](docs/ARCHITECTURE.md) | Tech stack, project layout, API/auth flow, GST and ITC math, receipts |
| [Deployment](docs/DEPLOYMENT.md) | Vercel build and deploy, environment variables, SPA rewrites, CORS |

## Project layout

```text
src/
  api.ts / types.ts     API client and shared request/response types
  App.tsx               Routes, role guards, shared catalogue and cart state
  auth/ contexts/       Session storage, auth state, toasts
  components/ pages/    Reusable UI components and route screens
  utils/                GST/ITC math, receipts, WhatsApp, CSV, labels, scan feedback
public/                 Static assets
vercel.json             SPA rewrite for Vercel
```

See [Architecture](docs/ARCHITECTURE.md) for the full structure and module responsibilities.

## Contributing

- Open an issue or discuss larger changes before starting significant work.
- Work on a branch created from `main`, keep changes focused, and follow existing component and utility patterns.
- Run `npm run build` and confirm it passes before opening a pull request against `main`.
- Include a short summary and screenshots for UI changes. For bugs, include steps to reproduce, expected and actual behavior, browser/OS, and relevant console or network errors. Never paste passwords, JWTs, or other secrets.

`npm run lint` currently reports some pre-existing findings in untouched files; avoid introducing new ones.

## Related repositories

- [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) - Spring Boot API, PostgreSQL schema, Flyway migrations, and backend documentation (`docs/API.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`).
