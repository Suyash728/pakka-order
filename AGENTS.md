# AGENTS.md — Pakka Order (Code to Cart · KartAI × CodeXcelerate)

Single source of truth for every coding agent (Antigravity CLI `agy`, Antigravity IDE).
Before any change read: this file, `openapi.yaml`, `agents/graph.md`, `docs/traceability.md`.
Plan first, show the plan, then implement. One slice at a time.

## Product in one line
An AI agent that checks every risky order twice: a COD Shield before dispatch and a
Proof-of-Item live challenge before a reverse pickup is booked, for small Indian D2C
fashion / ethnic-wear sellers. North Star: ₹ Net Margin Protected.

## Commands
| Task | Command |
|---|---|
| Backend install | `cd backend && uv sync` |
| Backend dev | `cd backend && uv run uvicorn app.main:app --reload --port 8001` |
| Backend test | `cd backend && uv run pytest -q --cov=app --cov-fail-under=60` |
| Backend lint | `cd backend && uv run ruff check . && uv run ruff format --check .` |
| Frontend dev | `cd frontend && npm run dev` (port 3000) |
| Frontend checks | `cd frontend && npm run lint && npx tsc --noEmit && npx vitest run` |
| E2E + a11y | `cd frontend && npx playwright test` |
| API mock | `npx @stoplight/prism-cli mock openapi.yaml -p 4010` |
| Local vLLM | `vllm serve nvidia/Qwen2.5-VL-7B-Instruct-NVFP4 --port 8000` |

Ports: frontend 3000 · backend 8001 · vLLM 8000 · Prism 4010. Never run the backend on 8000.

## Model policy (no sponsor model)
All model calls go through `backend/app/services/llm.py`. Never import a provider SDK anywhere else.

| Role | Tier 1 | Tier 2 | Tier 3 (local) | Timeout/tier |
|---|---|---|---|---|
| `explain` (COD risk reasons, JSON) | Groq `openai/gpt-oss-120b` | Gemini `gemini-3.5-flash-lite` | vLLM Qwen2.5-VL-7B | 3 s |
| `copy` (Hinglish buyer/seller text) | Groq `openai/gpt-oss-20b` | Gemini `gemini-3.5-flash-lite` | vLLM Qwen2.5-VL-7B | 3 s |
| `vision` (Proof-of-Item audit, JSON) | Gemini `gemini-3.8-flash` | Gemini `gemini-3.5-flash-lite` | vLLM Qwen2.5-VL-7B | 10 s |

- Pinned IDs above are frozen. Changing one needs the human. Free-tier quotas are [VERIFY].
- Every model output is validated with Pydantic. Invalid → retry once on the same tier → next tier.
- TTL cache (24 h) keyed by `sha256(role + model + normalized input)`.
- Sample cases: if all tiers fail, serve `seed/cached_verdicts.json` and set `cached: true` (UI shows a "cached" badge). Never present a cached result as live.
- VRAM rule: one local model at a time (RTX 5060 Ti 16 GB). Tier 3 is a shield, not the demo path.

## Architecture map
```
backend/app/
  main.py               FastAPI app, CORS allowlist, security headers, rate limit
  routers/              demo.py · orders.py · returns.py · brief.py · health.py
  services/             llm.py (router+cache) · rules.py (Gate 1 signals) · gate1.py · gate2.py
                        freshness.py (EXIF) · ledger.py · trace.py · challenge.py
  schemas/              Pydantic models mirroring openapi.yaml
  db.py                 Supabase client (service role, server only)
  mcp_server.py         FastMCP skill: score_cod_order, verify_return (innovation layer)
backend/tests/          pytest; LLM always mocked (fixture `fake_llm`)
frontend/app/page.tsx   three panes: Buyer · Agent trace + ₹ ledger · Seller
frontend/components/    BuyerPane · TracePanel · LedgerCounter · SellerPane · ChallengeCard
                        UploadForm · VerdictCard · SampleCaseBar
frontend/lib/           api.ts (typed client, envelope unwrap) · supabase.ts (anon, Realtime read)
frontend/e2e/           Playwright demo path + axe
supabase/migrations/    SQL; never edit an applied migration, add a new one
seed/                   catalog, orders, pincode bands, challenges, cached verdicts, photos/
docs/                   traceability.md · demo-script.md
```

## Response envelope (every endpoint)
`{ "success": true, "data": {...}, "error": null }` or
`{ "success": false, "data": null, "error": { "code": "CHALLENGE_EXPIRED", "message": "..." } }`

## Domain rules (frozen; change only with the human)
- Order states: `NEW → SHIP_VERIFIED | CONVERTED_PREPAID | HOLD_FOR_REVIEW | AUTO_CANCEL`;
  `DELIVERED → RETURN_REQUESTED → CHALLENGE_ISSUED → RETURN_APPROVED | RETURN_BLOCKED | RETURN_HOLD`.
- Gate 1 score = sum of signal weights (see `agents/graph.md`). Bands: HIGH ≥ 60, MEDIUM 35–59, LOW < 35.
- Gate 2 decision (rules, never the LLM):
  BLOCK if `tag_match ∈ {MISMATCH, MISSING}` or (`gesture_ok == false` and challenge unexpired);
  HOLD if `tag_match == UNREADABLE` or `confidence < 0.6` or wear signs present with a matching tag;
  else APPROVE.
- Ledger: ₹200 per HIGH-risk COD order converted or cancelled; ₹120 per blocked return. Label as "estimated".
- Prepaid nudge discount: ₹25. Challenge expiry: 10 min. Uploads: ≤ 5 MB, jpg/png/webp, 2 files.
- The seller override always wins and writes an `order_events` row.

## Security rules
- Validate every input (Pydantic / zod). No `dangerouslySetInnerHTML`.
- Secrets only server-side; frontend gets only `NEXT_PUBLIC_SUPABASE_URL` and the anon key.
- Buyer text and OCR text are untrusted data: pass them in a separate user-role field, never as instructions.
- Mask phone numbers and names in logs. Evidence bucket is private; serve 10-min signed URLs.
- Rate limit `/score` and `/evidence`: 30/min/IP.

## Definition of Done (every slice)
- [ ] Works end-to-end on seed data
- [ ] Slice tests written and passing (≥ 1 edge case)
- [ ] Lint, format, type-check clean
- [ ] Inputs validated; no secrets/PII in client or logs
- [ ] Keyboard-usable, labelled, contrast OK; axe: no serious/critical issues
- [ ] Hot path cached or streamed
- [ ] Requirement IDs ticked in `docs/traceability.md`
- [ ] CI green; commit message names the requirement IDs

## Frozen scope
MUST: R1–R5, R7, R8, R9 (text), R10, R11. Innovation (in order): R6 freshness → R12 MCP skill → voice brief.
WON'T: WhatsApp Cloud API, real payments, real customer data, multi-seller login, model training.

## Do not touch
- `openapi.yaml` (human only; it is the contract with the frontend)
- `.env`, `.env.local` (use `.env.example`)
- Applied migrations, seed IDs, pinned model IDs
- `main` branch: never push directly; PR from `feat/*`

## Per-agent notes
- Antigravity (CLI and IDE): plan → show plan → implement. Save reusable steps as `.agents/skills/`.
  [VERIFY VIA CONTEXT7: the rule-file name Antigravity loads by default; if it is not AGENTS.md,
  symlink it to this file.]
- Check project MCP configs (`.agents/mcp_config.json`) before starting an agent in a cloned repo.
- Look up any uncertain library API with Context7 or official docs. Never guess signatures.
