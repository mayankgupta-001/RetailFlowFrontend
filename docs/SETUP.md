# Setup

Local development setup for RetailFlow Frontend. For deployment see [Deployment](DEPLOYMENT.md).

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (required by Vite 8)
- npm
- Git
- A running RetailFlow backend, either locally at `http://localhost:8080` or a deployed API URL

For local backend setup, see the [backend setup guide](https://github.com/mayankgupta-001/RetailFlowBackend/blob/main/docs/SETUP.md).

## 1. Clone and install

```bash
git clone https://github.com/mayankgupta-001/RetailFlowFrontend.git
cd RetailFlowFrontend
npm install
```

## 2. Configure environment

Copy the example environment file and adjust if needed:

```bash
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env`. The default is:

```env
VITE_API_BASE_URL=http://localhost:8080
```

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes | Base URL of the RetailFlow backend API, without a trailing slash. Use `http://localhost:8080` locally or `https://retailflowbackend.onrender.com` for the hosted API. |

Notes:

- `.env` is git-ignored. Do not commit local environment files or credentials.
- Vite embeds `VITE_` variables at dev-server start and at build time. Restart `npm run dev` or rebuild after changing them.
- Everything prefixed with `VITE_` is included in the browser bundle. Never put secrets, JWT signing keys, or database credentials in frontend environment variables.

## 3. Run the app

Start the backend first (it seeds the first admin account from `ADMIN_USERNAME` / `ADMIN_PASSWORD`), then run:

```bash
npm run dev
```

Open <http://localhost:5173> and sign in with that admin account or any account an admin has created.

If the browser reports a CORS error, set the backend's `FRONTEND_URL` to the exact browser origin (for example `http://localhost:5173`, no trailing slash) and restart the backend. For other origins, use the backend's `CORS_ALLOWED_ORIGIN_PATTERNS` setting.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server with hot reload |
| `npm run build` | Type-check with `tsc -b` and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint across the project |

`npm run build` is the required pre-PR check. `npm run lint` currently reports some pre-existing findings in untouched files; avoid introducing new ones.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Browser reports a CORS error | Backend `FRONTEND_URL` must match the browser origin exactly, including scheme and port, with no trailing slash. Restart the backend after changing it. |
| Camera scanner does not start | Camera access requires HTTPS or `localhost` plus browser permission. On unsupported devices, use keyboard-wedge or manual barcode entry. |
| Print window does not open | Allow pop-ups for the site and try again. Receipts, credit notes, and barcode labels open print windows. |
| Changed `.env` has no effect | Vite embeds variables at startup/build. Restart `npm run dev` or rerun `npm run build`. |
| Login fails with the seeded admin | Confirm the backend has `ADMIN_USERNAME` / `ADMIN_PASSWORD` set and that the account was seeded on first start. |
| WhatsApp share opens an empty or wrong chat | Use a 10-digit Indian mobile number, or prefix an international number with `+`. |
| API calls timeout on the hosted backend | The hosted Render service may need a few seconds to wake after inactivity; retry. |
