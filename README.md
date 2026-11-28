 <!-- Make sure you remove or adjust any `[VERIFY: ...]` items below that aren't merged yet (such as Gate 2 / freshness / voice / MCP features), and fill in your live URLs and real test/Lighthouse metrics before committing. -->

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

- **Sample Day Loader:** Loads synthetic order and return cases from `seed/` (`30` orders and `4` named demo cases) into a three-pane Next.js + shadcn/ui layout.
- **Live Trace Stream:** Streams agent execution steps (node, tool, model tier, latency in ms) over Server-Sent Events (SSE) alongside a live **₹ savings counter**.

### 2. Gate 1 — COD Risk Scoring & Hinglish UPI Nudge

- **Risk Explanation:** Evaluates COD orders and surfaces clear risk reasons (`R2`).
- **Hinglish Conversion Nudge:** Generates a contextual Hinglish buyer message to encourage prepaid UPI conversion, tracking `+₹200` saved per converted COD order (`R3`).

### 3. Gate 2 — Live Challenge & Return Vision Audit `[VERIFY IF ALL SUB-FEATURES ARE MERGED]`

- **Live Challenge:** Issues a live gesture/pose challenge to prevent static photo reuse (`R4`).
- **Private Evidence Storage & Vision Audit:** Uploads return photos to Supabase private storage (`return-evidence`) and audits invoice-to-tag match (`MISSING`, `UNREADABLE`, or `MATCH`) (`R5`).
- **Verdict Band & Seller Override:** Routes returns into `BLOCK` (`+₹120` saved), `HOLD`, or `APPROVE`, with seller override support (`R7`, `R9`).

### 4. Additional Capabilities `[VERIFY WHICH ARE INCLUDED]`

- **Freshness Flags:** Flags suspicious or stale return media (`R6`).
- **MCP Integration & Voice Brief:** Exposes backend tools via MCP and generates a seller voice brief (`R12`).

_(Remove any items in #3 or #4 that are not implemented in your final build.)_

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
| Backend (`ruff`, `pytest`, `bandit`)                                   | `[PASTE_PASS_AND_COVERAGE_%]` |
| Frontend (`eslint`, `prettier`, `tsc`, `vitest`, `npm audit`, `build`) | `[PASTE_PASS_STATUS]`         |
| E2E + Accessibility (`Playwright` + `axe-core`)                        | `[PASTE_PASS_COUNT]`          |
| Secret Scan (`gitleaks`)                                               | `[PASTE_0_LEAKS]`             |
| Lighthouse (Perf / A11y / Best Practices / SEO)                        | `[PASTE_SCORES]`              |

---

## AI Disclosure & Attribution

- Full list of runtime AI models and development tools: [`AI_DISCLOSURE.md`](./AI_DISCLOSURE.md)
- Started from [`Suyash728/hackathon-starter`](https://github.com/Suyash728/hackathon-starter) (MIT License)
- Licensed under the [MIT License](./LICENSE)
  EOF

```

```
