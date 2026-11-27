# F. Submission pack — Pakka Order

Submit by **Sun 29 Nov 21:00 IST** (hard deadline 23:59). Format and video length: check Discord.

## 1. README template (`README.md`)
```md
# Pakka Order — AI margin shield for India's D2C fashion sellers
Checks every risky order twice: a COD Shield before dispatch and a Proof-of-Item live challenge
before a reverse pickup is booked. Built for Code to Cart (KartAI × CodeXcelerate), 28–29 Nov 2026.

**Live:** <vercel url> · **API:** <render url>/health · **Video:** <link> · ![CI](badge)

## Who it's for
Small D2C fashion and ethnic-wear sellers (Instagram/WhatsApp, own store, Meesho), ~60% COD.
COD orders fail 24.15% of the time vs 3.61% prepaid (Meesho prospectus); festive wardrobing costs
ethnic-wear sellers ₹100–120 per returned order (Business Standard, Oct 2026).

## What's different
| Existing | Gap | Pakka Order |
|---|---|---|
| COD risk apps (GoKwik, RTOGuard, Cashfree) | Stop at dispatch | Same order record continues into returns |
| WhatsApp COD confirmation (iCarry) | No reasons, no prepaid incentive | Explained risk + Hinglish UPI nudge |
| Return photo rules / image match (ClickPost, Happy Returns) | Static photos, after pickup | Live random challenge + tag-to-invoice match, before pickup |

## Try it in 60 seconds
Open the live link → **Load sample day** → follow the 5 sample-case buttons.

## Architecture
<mermaid diagram from the plan>

## How decisions are made
Rules decide; models extract and explain. (Gate 1 signal table · Gate 2 decision rules — see agents/graph.md)

## Run locally
uv / npm commands from AGENTS.md · env names in .env.example · `vllm serve ...` for Privacy Mode.

## Quality evidence
(table from docs/quality-kit.md §7)

## Traceability
docs/traceability.md (R1–R12)

## Data, privacy and limits
Synthetic orders and pincode bands; our own photos; mocked UPI and courier. Evidence in a private bucket
via 10-minute signed URLs. Known limits: vision accuracy measured only on our sample set.

## AI disclosure
AI_DISCLOSURE.md

## Team
Suyash Satish Kerkar — AI & backend · Vaishnavi Rawat — frontend & UX
```

## 2. Demo video script (core 90 s; extend to 2–3 min with the optional rows)
| Time | Screen | Voiceover |
|---|---|---|
| 0:00–0:08 | Three panes, ₹0. Click **Load sample day** | "Festive week for a small ethnic-wear seller. Most orders are cash on delivery." |
| 0:08–0:25 | PO-0101: ₹2,499 lehenga, 1:47 a.m., "near Hanuman mandir". Run COD check → HIGH, reasons in trace | "Before it ships, Pakka Order scores the order and explains why, in plain words." |
| 0:25–0:40 | Buyer bubble in Hinglish, ₹25 off UPI → Pay → CONVERTED_PREPAID, counter +₹200 | "Instead of cancelling a real customer, it converts them to prepaid." |
| 0:40–1:08 | PO-0402 return → challenge "tag 2 ungliyon ke saath" → upload worn kurta, no tag, no gesture → BLOCK, +₹120 | "Before the seller pays for a pickup, the buyer has to prove they hold the original, unworn item. Old or downloaded photos can't pass a live, random challenge." |
| 1:08–1:20 | PO-0404 genuine: tag + 2 fingers + torn seam → APPROVE | "Honest buyers are approved in seconds." |
| 1:20–1:30 | Seller brief in Hinglish + Override | "The seller stays in control — and any seller co-founder agent can call this as a skill." |
| *opt* 1:30–1:50 | Trace panel close-up: tiers, ms, a `fallback` row | "Every decision is traceable. If a model is down, the next tier takes over." |
| *opt* 1:50–2:10 | Architecture slide + MCP Inspector calling verify_return | "Next.js, FastAPI, Supabase; Groq and Gemini behind one router; local GPU as a shield." |
| *opt* 2:10–2:30 | Impact slide | "About ₹1.3 lakh a year protected for one small seller — margin that was already earned." |

Recording: OBS, 1080p, browser at 125%, notifications off, sample cases pre-warmed (cache hit = smooth).

## 3. Judge Q&A (two sentences each)
1. **How is this different from GoKwik or RTOGuard?** They score COD orders at checkout and stop there. We include that, and add Proof-of-Item, which checks returns in the buyer's chat before the seller pays for a pickup.
2. **Can't a fraudster just do the gesture with the worn item?** Yes — the gesture only defeats old or downloaded photos. The tag-to-invoice match and wear signs catch worn or swapped items, and anything uncertain goes to the seller as HOLD rather than auto-approval.
3. **Won't honest buyers get blocked?** Blocks need hard evidence (missing or wrong tag, or no live gesture); low confidence becomes HOLD. The seller can override in one tap, and every decision has a visible reason.
4. **How accurate is the vision check?** We tested it on our own photo sets and treat confidence below 0.6 as HOLD. The tag match is a text comparison, so the hard decision doesn't depend on subjective "wear" judgement.
5. **Isn't two photos too much friction?** It's only asked when a return is requested, takes about 30 seconds, and photo verification for high-value fashion returns is already common. The alternative is the seller paying for every pickup blind.
6. **Where does real risk data come from?** The demo uses synthetic pincode bands. In production it comes from the seller's own delivery history and courier status APIs, and gets better as more sellers share anonymised signals.
7. **What about privacy of buyer photos?** Photos sit in a private bucket, are served only through 10-minute signed URLs, and are kept only for the return window; names and phones are masked and hashed. All demo data is synthetic.
8. **How does this fit KartAI?** Tanu already handles a seller's listings, ads and follow-ups; it doesn't protect margin on fraud and returns. Pakka Order ships as an MCP skill — score_cod_order and verify_return — that a seller co-founder agent can call.

## 4. Build-in-public post
Not required by the event. Optional after results.
