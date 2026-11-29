# Deploy: Render (API) + Vercel (UI)

Order matters: deploy the API first, then the UI with the API URL, then put the UI URL back into the
API's `CORS_ORIGINS`.

## 1. Render: backend API

**Option A, Blueprint (recommended):** Render dashboard → **New → Blueprint** → pick this repo.
It reads [`render.yaml`](../render.yaml) and asks for the secret values below.

**Option B, manual web service:**

| Setting | Value |
|---|---|
| Runtime | Python 3 |
| Root directory | `backend` |
| Build command | `pip install uv && uv sync --frozen --no-dev` |
| Start command | `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health check path | `/health` |
| Region | Singapore (closest to Supabase Mumbai) |

**Environment variables (Render → Environment):**

| Key | Required | Value / where to find it |
|---|---|---|
| `PYTHON_VERSION` | yes | `3.12.13` |
| `GROQ_API_KEY` | yes | console.groq.com → API Keys |
| `GEMINI_API_KEY` | yes | aistudio.google.com → Get API key |
| `SUPABASE_URL` | yes | Supabase → Project Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Supabase → Project Settings → API → `service_role` key. **Server only.** |
| `CORS_ORIGINS` | yes | Your Vercel URL, e.g. `https://pakka-order.vercel.app`. Comma-separate several; no trailing slash, no `*` |
| `RATE_LIMIT` | no | Default `30/minute` (applies to `/score` and `/evidence` per IP) |
| `PRIVACY_MODE` | no | Leave unset on Render. `true` forces the local vLLM tier only, which Render doesn't have |
| `VLLM_BASE_URL` | no | Leave unset on Render; the local GPU tier is for the desktop fallback only |

Model IDs are pinned in code (`backend/app/services/llm.py`); don't set the `*_MODEL` overrides.

**Check:** `https://<render-service>.onrender.com/health` →
`{"success":true,"data":{"status":"ok","tiers_up":[...]},"error":null}`

Notes
- The Supabase project needs `supabase/migrations/0001_init.sql` applied (7 tables, RLS on).
- The API keeps demo state in memory and writes it to Supabase in the background. Render's free plan
  sleeps after ~15 minutes idle and restarts empty: always click **Load sample day** first.
- Cold start on the free plan is ~30–60 s. Open `/health` a minute before demoing.

## 2. Vercel: frontend

Vercel → **Add New → Project** → import this repo.

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| Root directory | `frontend` |
| Build command | `npm run build` (default) |
| Install command | `npm ci` (default) |
| Node.js version | 22.x (Project Settings → General) |

**Environment variables (Production and Preview):**

| Key | Required | Value |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | yes | `https://<render-service>.onrender.com`. No trailing slash. Also feeds the CSP `connect-src` |
| `NEXT_PUBLIC_SUPABASE_URL` | no | Same Project URL as Render. Enables Realtime trace updates (the UI polls without it) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no | Supabase → API → `anon` / publishable key. **Never the service_role key** |

`NEXT_PUBLIC_*` values are baked in at build time: **redeploy** after changing them.
Add them as type **Config**, not Secret: `NEXT_PUBLIC_*` values ship to the browser, so Vercel warns
("Remove the public framework prefix…") if they are marked Secret. Saved secrets can't be switched;
delete and re-add. `NEXT_PUBLIC_API_BASE_URL` is accepted as an alias of `NEXT_PUBLIC_API_URL`.

## 3. Close the loop

1. Copy the Vercel production URL into Render's `CORS_ORIGINS` and let Render redeploy.
2. Open the Vercel URL → **Load sample day** → run the 5-step demo script once (this also warms
   the model cache).
3. Paste both URLs into the README's top links.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Header says "Server unreachable", console shows a CORS error | `CORS_ORIGINS` on Render must exactly match the Vercel origin (scheme + host, no slash) |
| Vercel warns "Remove the public framework prefix to keep this value private" | The variable is typed Secret; delete it and re-add as Config (these values are public by design) |
| Console shows "Refused to connect … violates Content Security Policy" | `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_SUPABASE_URL` missing or wrong at build time; fix and redeploy Vercel |
| Every reason says "Cache" / verdict has a `cached` badge | Model keys missing or quota hit on Render; check `/health` and the Render logs |
| `429 RATE_LIMITED` while rehearsing | Raise `RATE_LIMIT` on Render, e.g. `120/minute` |
| First request takes ~1 minute | Free-plan cold start; warm `/health` first |
| Build fails: `No interpreter found for Python ==3.12.*` (log shows "Installing Python version 3.14…") | Render used its default Python. `backend/.python-version` pins 3.12.13; on an older commit, set env `PYTHON_VERSION=3.12.13` and redeploy |
