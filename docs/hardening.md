# E. Hardening pass — Sun 29 Nov 10:00–14:00 (after the 04:48 freeze)

Rule: fix HIGH gaps only. No new features. Re-run CI after every fix.

## Audit prompt (both agents, own side of the repo)
```
Read AGENTS.md and docs/quality-kit.md. Do not add features. Audit <backend|frontend> against the six
pillars below. Output a table: pillar | finding | severity (HIGH/MED/LOW) | file:line | fix (1 line).
Then fix HIGH findings only, one commit per fix, and paste the CI-equivalent commands' raw output.
Pillars: code quality · security · efficiency · testing · accessibility · problem alignment (docs/traceability.md).
```

## Checklist
| Pillar | Check | Owner |
|---|---|---|
| Testing | Backend coverage ≥ 60%; every MUST req has a passing test; Playwright demo path green | both |
| Security | No secrets in repo (gitleaks); uploads re-encoded; RLS verified by an anon `select` on challenges (must fail); CORS only Vercel + localhost | Suyash |
| Efficiency | Measure p95 for /score and /evidence (20 calls each); cached path < 300 ms; README table filled | Suyash |
| Accessibility | axe clean on every view; full keyboard run of all 5 beats; Lighthouse a11y ≥ 95 | Vaishnavi |
| Code quality | ruff/eslint/tsc clean; no dead code or TODOs; `.env.example` complete | both |
| Alignment | `docs/traceability.md` all MUST rows ticked; README matches the deployment | Suyash |

## Fallback drill (do it once)
1. Set an invalid GROQ_API_KEY on a local run → scoring still works via Gemini; trace shows `fallback`.
2. Stop the network to Gemini (or invalid key) on `return_wardrobing` → cached verdict served with the badge.
3. Restore keys. Never leave the deployed app on cached mode by accident.
