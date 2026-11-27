# Quality kit (tier L) — paste into the repo during Slice 1

Snippets are starting points. Check every library API with Context7 before use [VERIFY VIA CONTEXT7].

## 1. LLM mock fixture — `backend/tests/conftest.py`
```python
import pytest
from app.services import llm

class FakeLLM:
    """Returns canned JSON per role; can simulate timeouts and bad JSON."""
    def __init__(self):
        self.responses: dict[str, list] = {}   # role -> queue of dicts or Exceptions
        self.calls: list[tuple[str, str]] = []  # (role, tier)

    def queue(self, role: str, *items):
        self.responses.setdefault(role, []).extend(items)

    async def call(self, role: str, tier: str, **_):
        self.calls.append((role, tier))
        item = self.responses[role].pop(0)
        if isinstance(item, Exception):
            raise item
        return item

@pytest.fixture
def fake_llm(monkeypatch):
    fake = FakeLLM()
    monkeypatch.setattr(llm, "_provider_call", fake.call)  # the one seam in llm.py
    return fake
```
Rule for `llm.py`: every provider call goes through one private function `_provider_call(role, tier, ...)`
so tests patch a single seam.

## 2. Must-have backend tests
- `test_rules_bands`: PO-0101 → HIGH; a clean prepaid order → LOW; a MEDIUM case.
- `test_explain_schema_retry_then_fallback`: bad JSON, bad JSON → falls to the next tier.
- `test_timeout_falls_to_next_tier`: `asyncio.TimeoutError` on groq → gemini used; trace status `fallback`.
- `test_cache_hit_skips_model`: second identical call makes zero provider calls.
- `test_decide_block_hold_approve`: fixtures for PO-0402 / PO-0403 / PO-0404 verdicts.
- `test_expired_challenge_410`, `test_upload_413_415_422`, `test_override_writes_event`, `test_ledger_totals`.

## 3. Playwright + axe — `frontend/e2e/demo.spec.ts`
```ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("demo path is accessible and complete", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /load sample day/i }).click();
  await expect(page.getByRole("region", { name: /agent trace/i })).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});
```
Add one test per beat (score → pay → challenge → upload → verdict → override), all keyboard-driven.

## 4. Security headers
FastAPI (`main.py`): CORS from `ALLOWED_ORIGINS` only; middleware adding
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
Next.js (`next.config.js` `headers()`): same three plus a CSP allowing `self`, the API origin,
the Supabase origin (https + wss) and Supabase storage for signed image URLs.

## 5. Rate limit
`slowapi` (or equivalent) on `/score` and `/evidence`: 30/minute per IP → 429 `RATE_LIMITED` envelope.

## 6. Lighthouse
`npx lighthouse https://<app>.vercel.app --only-categories=performance,accessibility,best-practices --view`
Targets: accessibility ≥ 95, performance ≥ 85.

## 7. README "Quality evidence" section template
```md
## Quality evidence
| Pillar | Evidence |
|---|---|
| Tests | ![CI](badge) · backend coverage XX% · N Playwright tests incl. axe |
| Security | SECURITY.md threat model · RLS on all tables · private evidence bucket · gitleaks |
| Efficiency | p95 /score X s · /evidence X s (cached X ms) · TTL cache |
| Accessibility | Lighthouse a11y XX · keyboard path documented · aria-live verdicts |
| Alignment | docs/traceability.md (R1–R12) |
```
