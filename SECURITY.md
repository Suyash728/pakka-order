# Security — Pakka Order

Prototype built for the Code to Cart buildathon. All order data is synthetic; payments are mocked.

## Threat model
| Threat | Where | Mitigation |
|---|---|---|
| Malicious upload (huge/odd file, polyglot) | `/api/returns/{id}/evidence` | ≤ 5 MB, magic-byte check for jpg/png/webp, re-encode with Pillow, private bucket |
| Prompt injection via buyer note or text in a photo | `explain`, `vision_audit` | Untrusted text passed as data in a separate field; no tools exposed to the model; output must match a Pydantic schema; rules (not the model) set state |
| Photo replay (old / downloaded image) | Gate 2 | Random gesture + target per request, nonce, 10-min expiry, EXIF freshness flags |
| Secret leakage | Frontend, logs | Keys server-side only; frontend gets anon key; `.env` git-ignored; gitleaks in CI |
| Data exposure | Supabase | RLS on every table; anon read-only for demo seller; evidence via 10-min signed URLs |
| PII in logs | Backend | Names and phones masked; phone stored only as a hash |
| Abuse / cost blow-up | Model endpoints | 30 req/min/IP rate limit; TTL cache; cached verdicts for sample cases |
| XSS | Frontend | React escaping; no `dangerouslySetInnerHTML`; CSP + security headers |

## Reporting
Open a GitHub issue marked `security` or email the maintainers listed in the README.
