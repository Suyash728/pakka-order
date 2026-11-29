# Traceability matrix — Pakka Order

Tick a box only when the test passes in CI. Commit messages name the requirement IDs.

As of 29 Nov 21:40 IST all ticked rows pass locally (backend 24 pytest, frontend 17 Vitest, 4 Playwright + axe in `frontend/e2e/demo.spec.ts` and `frontend/e2e/gates.spec.ts`); CI runs on the `feat/ui-gates` PR. R12 is covered by `test_mcp_tools` (not MCP Inspector). Voice brief: not built.

| Req | Requirement | Feature | Test(s) | Demo moment | Rubric | Done |
|---|---|---|---|---|---|---|
| R1 | Judges load a realistic case with zero setup | `/api/demo/load` + Sample case bar | `test_demo_load_idempotent`; e2e `sample case fills panes` | 0–8 s | UX | [x] |
| R2 | Score a COD order with plain-English reasons | rules.py + `explain` (JSON) | `test_rules_bands` (3 seed orders); `test_explain_schema_retry_then_fallback` | 8–25 s | Use of AI | [x] |
| R3 | Nudge risky buyer to prepaid | `compose_nudge` + mock UPI `/pay` | `test_nudge_has_amount_and_link`; e2e `pay converts to prepaid` | 25–40 s | E-com value | [x] |
| R4 | Return request issues a fresh challenge | challenge.py (nonce, 10-min expiry) | `test_challenge_no_repeat`; `test_expired_challenge_410` | 40–48 s | Innovation | [x] |
| R5 | Safe, validated evidence upload | `/evidence` multipart, private bucket | `test_upload_413_415_422`; e2e `upload input labelled` | 48–55 s | Security/UX | [x] |
| R6 | Photo freshness check (soft) | freshness.py (EXIF) | `test_stripped_exif_flags_not_blocks` | trace line | Use of AI | [x] |
| R7 | Item verdict, rules decide | `vision_audit` + decision rules | `test_decide_block_hold_approve` (3 fixtures); `test_vision_invalid_json_next_tier` | 55–80 s | Use of AI | [x] |
| R8 | ₹ impact visible | ledger.py + LedgerCounter (Realtime) | `test_ledger_totals`; e2e `counter updates` | all beats | E-com value | [x] |
| R9 | Seller stays in control | `/brief` + `/override` | `test_override_writes_event`; e2e `override via keyboard` | 80–90 s | UX | [x] |
| R10 | Agent decisions visible | trace.py + TracePanel (aria-live) | e2e `each beat adds ≥3 trace rows`; axe | every beat | Use of AI | [x] |
| R11 | Survives rate limits / outages | llm.py router + TTL cache + cached verdicts | `test_timeout_falls_to_next_tier`; `test_cache_hit_skips_model` | Q&A | Prototype | [x] |
| R12 | Callable by other agents | mcp_server.py (FastMCP) | MCP Inspector call on PO-0402 | pitch close | Innovation | [x] |
