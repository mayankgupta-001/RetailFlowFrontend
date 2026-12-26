# Deployment

The frontend is a static Vite build deployed on Vercel, calling the RetailFlow backend on Render.

| | |
|---|---|
| **Live app** | <https://retailflow-frontend-drab.vercel.app> |
| **Backend API** | <https://retailflowbackend.onrender.com> |

## Vercel setup

1. Import the repository into Vercel. Vercel detects Vite and uses build command `npm run build` with output directory `dist`.
2. Add `VITE_API_BASE_URL` for the Production environment, pointing at the backend URL (for example `https://retailflowbackend.onrender.com`). Optionally add the same variable for Preview environments if previews should use the same API.
3. Deploy.

`vercel.json` rewrites every path to `/index.html` so client-side routes such as `/checkout`, `/reports`, and `/settings` work on direct load and refresh.

Because Vite embeds environment variables at build time, changing `VITE_API_BASE_URL` requires a redeploy; editing the variable alone does not update an existing bundle.

## Backend CORS

The backend must allow the browser origin of the deployed frontend:

- Set `FRONTEND_URL` on the backend to the exact origin (for example `https://retailflow-frontend-drab.vercel.app`), with no trailing slash.
- To allow Vercel preview deployments, set `CORS_ALLOWED_ORIGIN_PATTERNS` to a matching wildcard pattern (for example `https://retailflow-frontend-*.vercel.app`).

Restart or redeploy the backend after changing CORS settings.

## Runtime notes

- The app is static; there is no frontend server process to manage.
- The hosted backend on Render may take a few seconds to respond on the first request after a period of inactivity.
- Receipt, credit note, and barcode label printing rely on browser pop-ups; users must allow pop-ups for the deployed site.
- Camera scanning requires HTTPS (the Vercel deployment is served over HTTPS) and browser camera permission.

## Local production check

Before deploying, verify the production build locally:

```bash
npm run build
npm run preview
```

Set `VITE_API_BASE_URL` in `.env` before building to test against a specific backend.
