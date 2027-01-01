# RetailFlow Frontend

Web interface for **RetailFlow**, a retail point-of-sale, inventory, and reporting system. It is a single-page React application that talks to the [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) REST API.

| | |
|---|---|
| **Live app** | <https://retailflow-frontend-drab.vercel.app> |
| **Backend repository** | <https://github.com/mayankgupta-001/RetailFlowBackend> |

## Highlights

- **Point of sale** - barcode scanning with keyboard-wedge scanners or a camera, cart, manual or scheduled discounts, single or split Cash/UPI/Card payments, idempotent checkout, printed receipts, and WhatsApp sharing.
- **Products and labels** - paginated catalogue, search and category filters, low-stock alerts, barcode label sheets, GST-inclusive selling and cost prices with purchase GST rate and ITC eligibility.
- **Inventory and discounts** - stock in/out/corrections with movement history; scheduled fixed or percentage discounts with active windows.
- **Invoices and returns** - invoice lookup, duplicate-marked reprints with payment breakdowns, WhatsApp sharing, approval-based return requests, credit notes, and damaged-goods handling.
- **Reports** - dashboard, analytics, sales, returns, and GST reports with split-aware payment mix and UTF-8 CSV exports.
- **Access control** - JWT login with `ADMIN` and `CASHIER` roles; the backend remains the authority for every permission and business rule.
- **Opt-in demo workspace** - when the backend has `DEMO_MODE=true`, the login page shows a demo login card and the signed-in workspace shows a demo banner. Visitors start with an empty workspace (no sample data), the owner can pause/resume visitor writes, and only the owner can manually clear the workspace; nothing resets automatically.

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

Copy `.env.example` to `.env` and adjust the API URL if needed:

```bash
cp .env.example .env
```

```env
VITE_API_BASE_URL=http://localhost:8080
```

On Windows PowerShell, use `Copy-Item .env.example .env`. Start the development server:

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
| [Issue guidelines](docs/ISSUES.md) | How to report a bug, suggest an improvement, or share an idea |
| [Contributing](CONTRIBUTING.md) | Branch and commit conventions, code guidelines, checks, pull requests |
| [Security policy](SECURITY.md) | How to report a vulnerability privately |
| [Code of Conduct](CODE_OF_CONDUCT.md) | Community expectations |
| [License](LICENSE) | MIT license terms |

Issue forms and the pull request template live in `.github/`.

## Project layout

```text
src/
  api.ts / types.ts     API client and shared request/response types
  App.tsx               Routes, role guards, shared catalogue and cart state
  auth/ contexts/       Session storage, auth state, toasts
  components/ pages/    Reusable UI components and route screens
  utils/                GST/ITC math, receipts, WhatsApp, CSV, labels, scan feedback
public/                 Static assets
docs/                   Setup, features, architecture, deployment, and issue guides
.github/                Issue forms and pull request template
vercel.json             SPA rewrite for Vercel
```

See [Architecture](docs/ARCHITECTURE.md) for the full structure and module responsibilities.

## Issues and ideas

Anyone can open an issue - whether you hit a bug, want to improve an existing workflow, or have an idea for something new. Read the [issue guidelines](docs/ISSUES.md) first, then open an issue with the [bug report](https://github.com/mayankgupta-001/RetailFlowFrontend/issues/new?template=bug_report.yml) or [feature request](https://github.com/mayankgupta-001/RetailFlowFrontend/issues/new?template=feature_request.yml) template.

If you are not sure whether a problem belongs to the frontend or backend, open it here and describe what you saw. For security vulnerabilities, do not open a public issue - follow [SECURITY.md](SECURITY.md).

## License

MIT - see [LICENSE](LICENSE).

## Related repositories

- [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) - Spring Boot API, PostgreSQL schema, Flyway migrations, and backend documentation (`docs/API.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`).
