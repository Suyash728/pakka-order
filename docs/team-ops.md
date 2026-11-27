# I. Team ops — Suyash + Vaishnavi

## Ownership
| Area | Owner | Agent | Folder |
|---|---|---|---|
| Backend, agent pipelines, router, schema/RLS, MCP, backend tests, Render | Suyash | Antigravity CLI (`agy`) | `backend/`, `supabase/`, `seed/`, `agents/` |
| Frontend, trace + ledger UI, accessibility, Playwright, demo video | Vaishnavi | Antigravity IDE | `frontend/` |
| `openapi.yaml`, `AGENTS.md`, `docs/traceability.md`, README | Suyash (only editor) | — | root, `docs/` |

Nobody edits the other person's folder. Need a change there? Ask in chat.

## Branches and merge order
- `main` protected (PR + green CI). Branches: `feat/s1-spine-be`, `feat/s1-shell-fe`, `feat/s2-gate1-be`, …
- Merge order per slice: **backend PR first**, then frontend PR rebased on it.
- Small PRs (one slice side each). Squash-merge. Commit messages name requirement IDs, e.g.
  `feat(gate2): challenge + evidence upload (R4, R5)`.
- Contract change needed after 01:00? Suyash edits `openapi.yaml` in its own PR titled `contract:`, then
  pings Vaishnavi; she restarts Prism and regenerates types before continuing.

## Sync times (15 min, voice call)
| Time | Purpose |
|---|---|
| Sat 01:00 | Contract frozen; both deploys show hello-world |
| Sat 08:00 | Start Slice 1; quota test call to Gemini |
| Sat 13:00 | Integration check 1: frontend switches from Prism to real backend |
| Sat 18:00 | Integration check 2: Gate 1 end-to-end on deployed URLs |
| Sun 00:00 | **50% gate**: full demo path on deployed URLs, or apply cut list item 1 |
| Sun 04:48 | **Scope freeze** — stop features, sleep |
| Sun 10:00 | Hardening kickoff |
| Sun 17:00 | Video recording slot (backend must not be redeployed during recording) |
| Sun 20:00 | Submission dry run; submit by 21:00 |

## Vaishnavi's working rules (Antigravity IDE)
1. Start each slice in a fresh agent session; paste the F-prompt from `docs/slices.md`.
2. Ask for the plan first. Reject plans that touch `backend/` or `openapi.yaml`.
3. Generate API types from `openapi.yaml`, never hand-write response shapes.
4. Until 13:00 Saturday, work against the Prism mock (`localhost:4010`).
5. After every component: run `npm run lint && npx tsc --noEmit`. Before every PR: Vitest + Playwright.
6. If the agent loops on the same error twice: stop, use the bug-triage prompt below, or ping Suyash.

## Bug triage prompt (Appendix B — both agents)
```
Bug triage. Do not explore unrelated files.
EXPECTED: [...]  ACTUAL: [...]  ERROR (verbatim): [paste]
REPRO: [...]  RECENT CHANGE: [...]  SUSPECT: [file:line or unknown]
1. Root-cause hypothesis in <=3 bullets before editing.
2. Write a failing test that reproduces it.
3. Minimal fix; no refactors; never change pinned IDs or openapi.yaml without asking.
4. New test passes, full suite green - paste raw output.
5. One retry max; then stop and list what you ruled out.
```
