# BriefReady Frontend

React + Vite + Tailwind CSS v4 frontend for BriefReady (`Clarify before you build.`).

## Local Development

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

## Environment Variables

| Variable | Example | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` (local) / `https://<your-render-url>` (prod) | Base URL of the FastAPI backend (no trailing slash) |
| `VITE_USE_MOCK` | `false` | Set `true` only for offline mock JSON mode |

## Deploying on Vercel

1. Import the `kabirpatel1310/briefready` repository in Vercel.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite** (`npm run build`, output `dist`).
4. Add Environment Variables:
   - `VITE_API_URL` = `https://<your-render-backend-url>`
   - `VITE_USE_MOCK` = `false`
5. After deploying, copy your exact Vercel URL (e.g. `https://briefready.vercel.app`, no trailing slash) into `ALLOWED_ORIGINS` on the Render backend and redeploy the backend.
