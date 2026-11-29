# Pakka Order

[![CI](https://github.com/Suyash728/pakka-order/actions/workflows/ci.yml/badge.svg)](https://github.com/Suyash728/pakka-order/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**Two-gate AI protection for Indian D2C merchants against COD RTO losses and fraudulent e-commerce returns—with live agent traces, verifiable vision audits, and real-time ₹ savings.**

- **Live App:** `[ADD_VERCEL_URL]`
- **API Health:** `[ADD_RENDER_URL]/health`
- **Demo Video:** `[ADD_VIDEO_URL]`

---

## Overview

Indian D2C sellers lose margin at two points in the order lifecycle:

1. **Before dispatch (COD / RTO risk):** High-risk Cash-on-Delivery orders ship without intervention instead of nudging likely buyers to prepaid UPI.
2. **After delivery (Return fraud):** Reused return photos, switched/worn items, and missing tags slip past manual checks—while genuine customers can be wrongly rejected without human review.

**Pakka Order** brings both gates into a single three-pane operator workspace so sellers see _why_ an order or return is flagged, follow every AI decision step in real time, and retain final override control.

---

## What It Does

### 1. Three-Pane Operator Workspace & Live Agent Trace

- **Demo script bar:** One click loads synthetic cases from `seed/` (30 orders, 4 named demo cases) into three panes: **Buyer chat** (what the buyer sees on WhatsApp), **Agent trace**, and **Seller co-founder** (`R1`).
- **Live agent trace:** A pipeline strip lights up each node of the active gate, and a timeline lists every step with status (ok / retry / fallback / cached), model tier, model, and latency. Rule-only steps are labelled "rules", never a model. Updates via Supabase Realtime with polling fallback (`R10`).
- **₹ counter + KPIs:** Margin protected (estimated) counts up with a `+₹` pop on every save, next to COD saved, returns blocked and on-hold counts (`R8`).

### 2. Gate 1 — COD Risk Scoring & Hinglish UPI Nudge

- **Risk score:** Deterministic signals (`services/rules.py`: pincode RTO band, vague address, value anomaly, late night, first-time COD, phone pattern) give a 0–100 score and LOW / MEDIUM / HIGH band, shown as a meter with each signal's weight (`R2`).
- **Plain-English reasons:** The `explain` model turns the signals into 2–4 reasons; order text is passed as data, never as instructions (`R2`).
- **Hinglish prepaid nudge:** MEDIUM/HIGH orders get a Hinglish chat message with a ₹25-off mock UPI button; paying converts the order to prepaid and adds `+₹200` once (`R3`, `R8`).

### 3. Gate 2 — Proof-of-Item before a reverse pickup

- **Live challenge:** A return request issues a random gesture × target (e.g. "MRP tag with a thumbs up"), a single-use nonce and a 10-minute countdown. A nonce the server did not issue is rejected with `410` (`R4`).
- **Validated upload:** Exactly 2 photos, ≤ 5 MB, JPG/PNG/WebP, checked in the browser and on the server, then re-encoded with Pillow before the audit. Photos are audited in memory and not persisted (`R5`).
- **Vision audit:** The vision model receives the whole-item photo, the tag close-up and the catalog reference image, plus the dispatched invoice tag ID and the *issued* gesture/target. It returns `tag_match`, the tag text it read, `gesture_ok`, wear signs and confidence (`R7`).
- **Rules decide:** `BLOCK` if the tag is missing/mismatched or the gesture is absent; `HOLD` if unreadable, low confidence, or wear signs on a matching tag; otherwise `APPROVE`. Each check is shown as a Pass/Fail row with the rule that decided. `BLOCK` adds `+₹120` (`R7`, `R8`).
- **Seller in control:** One-tap override (Ship / Cancel, Approve / Block return) always wins and writes a trace row; a Hinglish daily brief summarises the day (`R9`).

### 4. Innovation layer

- **Photo freshness (soft signal):** EXIF checks flag `NO_EXIF`, `OLDER_THAN_CHALLENGE`, `SOFTWARE_EDITED`, `LOW_RESOLUTION`; flags add reasons but never decide alone (`R6`).
- **MCP skill:** `backend/app/mcp_server.py` exposes `score_cod_order` and `verify_return` so a seller co-founder agent can call Pakka Order as a tool (`R12`).
- **Voice brief:** not built (out of time); the brief is text only.

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js 16 + React 19 UI (:3000)"] -->|REST + SSE| API["FastAPI + LangGraph API (:8001)"]
    API --> LLM["LLM Router (backend/app/services/llm.py)"]
    LLM -->|Bulk / Fast Text| Groq["Groq API"]
    LLM -->|Hero Vision Audit| Gemini["Google Gemini (gemini-3.8-flash)"]
    LLM -->|Local GPU Fallback| vLLM["vLLM (:8000) Qwen2.5-VL-7B-NVFP4"]
    LLM -->|Offline / Quota Fallback| Cache["Cached Verdicts (seed/cached_verdicts.json)"]
    API --> DB["Supabase Mumbai (7 RLS tables + private return-evidence bucket)"]
```

### Multi-Tier Model Routing & Fallbacks

- All inference runs through `backend/app/services/llm.py` with automatic tier fallback across **Groq**, **Google Gemini (`gemini-3.8-flash`)**, and a **local vLLM server (`nvidia/Qwen2.5-VL-7B-Instruct-NVFP4` on `:8000`)**.
- When live tiers are unavailable or throttled, pre-generated model outputs in `seed/cached_verdicts.json` act as a fallback and the UI explicitly renders a **`cached`** badge.

---

## Tech Stack & Repository Layout

- **Frontend (`frontend/`):** Next.js 16, React 19, TypeScript, Tailwind CSS, shadcn/ui
- **Backend (`backend/`):** Python 3.12, `uv`, FastAPI, LangGraph (`agents/graph.md`)
- **Database & Storage (`supabase/`):** Supabase (Mumbai), `0001_init.sql` (7 tables, Row-Level Security enabled, private `return-evidence` storage bucket)
- **Contracts & Seed (`openapi.yaml`, `seed/`):** Frozen OpenAPI 3 specification + Prism mock support, synthetic order dataset, and photo shot list
- **Docs & Governance (`docs/`, `SECURITY.md`, `AI_DISCLOSURE.md`):** Requirement traceability (`docs/traceability.md`), quality kit (`docs/quality-kit.md`), threat model, and AI usage disclosure

---

## Local Development

### Prerequisites

- Python 3.12 + [`uv`](https://docs.astral.sh/uv/)
- Node.js 20+ and `npm`
- A Supabase project (Mumbai) with `0001_init.sql` executed and a private `return-evidence` bucket created
- _(Optional)_ Local GPU running `vllm serve nvidia/Qwen2.5-VL-7B-Instruct-NVFP4 --port 8000`

### 1. Environment Variables

Copy `.env.example` to `.env` and configure your keys locally (never commit `.env*` files):

```bash
cp .env.example .env
```

Check [`.env.example`](./.env.example) for the exact backend keys (Groq, Gemini, Supabase, `CORS_ORIGINS`, `LLM_MOCK`, `PRIVACY_MODE`) and the three `NEXT_PUBLIC_*` frontend variables.

### 2. Run Locally

```bash
# Backend API on port 8001 (port 8000 is reserved for local vLLM)
cd backend
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8001

# Frontend UI on port 3000 (new terminal)
cd frontend
npm install
npm run dev
```

### 3. Optional Contract Mock & Local Vision Server

```bash
# Prism API mock from frozen OpenAPI contract
npx @stoplight/prism-cli mock openapi.yaml -p 4010

# Local vision fallback model
vllm serve nvidia/Qwen2.5-VL-7B-Instruct-NVFP4 --port 8000
```

### Production Deployment

- **Backend (Render):** Build from `backend/` (Python 3.12) and run `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- **Frontend (Vercel):** Import `frontend/` with the three `NEXT_PUBLIC_*` environment variables configured.

---

## Requirements Traceability

See [`docs/traceability.md`](./docs/traceability.md) for the complete requirement-to-test mapping (`R1–R12`).

---

## Security & Privacy

- Standard `{success, data, error}` response envelope across API routes
- Pydantic request validation with input size limits
- Explicit `CORS_ORIGINS` allowlist (no wildcard `*`)
- Rate limiting and security headers configured per [`SECURITY.md`](./SECURITY.md)
- Supabase Row-Level Security (RLS) on all tables and private storage for `return-evidence`
- CI secret scanning via `gitleaks` and static security analysis via `bandit`

---

## Quality & Verification

Run the local verification suite and Lighthouse check before shipping:

```bash
# Backend lint, pytest (>=60% coverage), Bandit + Frontend lint, types, Vitest, audit, build
bash scripts/ci-local.sh

# Playwright + axe-core accessibility tests
cd frontend && npm run test:e2e

# Lighthouse audit
bash scripts/lighthouse.sh
```

| Check                                                                  | Result                        |
| ---------------------------------------------------------------------- | ----------------------------- |
| Backend (`ruff`, `pytest`, `bandit`)                                   | ruff clean · 24 passed · 71% coverage · bandit 0 medium/high |
| Frontend (`eslint`, `prettier`, `tsc`, `vitest`, `build`)              | all clean · 17 Vitest tests passed · production build OK |
| E2E + Accessibility (`Playwright` + `axe-core`)                        | 4 passed (demo load, COD pay +₹200, wardrobing BLOCK +₹120, keyboard override); 0 serious/critical axe issues |
| Secret Scan (`gitleaks`)                                               | runs in CI on every push      |
| Lighthouse (Perf / A11y / Best Practices / SEO)                        | not measured                  |

---

## AI Disclosure & Attribution

- Full list of runtime AI models and development tools: [`AI_DISCLOSURE.md`](./AI_DISCLOSURE.md)
- Started from [`Suyash728/hackathon-starter`](https://github.com/Suyash728/hackathon-starter) (MIT License)
- Licensed under the [MIT License](./LICENSE)
