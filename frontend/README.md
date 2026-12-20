# BriefReady Frontend

React 19 + Vite 8 + TypeScript + Tailwind CSS 4 frontend for BriefReady.

## Local Development

```bash
cd frontend
npm install
npm run dev
```

In development, Vite proxies `/api/*` to `http://127.0.0.1:8000/*` (stripping the `/api` prefix). Start the FastAPI backend on port `8000` for live analysis.

### Verification Commands

```bash
npm run typecheck
npm test
npm run build
npx vite preview
```

## Environment Variables

Copy `.env.example` to `.env` if you need custom values (never commit `.env`):

| Variable | Description | Example |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL for the Render backend (no trailing slash). Leave empty for local dev to use the Vite `/api` proxy. | `https://<your-render-url>` |
| `VITE_ANALYZE_ENDPOINT` | Path appended to `VITE_API_BASE_URL`. | `/analyze` |

`server.proxy` in `vite.config.ts` applies **only** to `vite` dev server — it is never used in production builds.

## Vercel Deployment Settings

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Framework Preset | `Vite` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Environment Variables | `VITE_API_BASE_URL=https://<your-render-url>` (no trailing slash), `VITE_ANALYZE_ENDPOINT=/analyze` |

`frontend/vercel.json` rewrites all routes to `/index.html` so SPA paths and read-only share links (`/#/share/...`) load cleanly.

Make sure the Render backend's `ALLOWED_ORIGINS` includes your deployed Vercel origin.
