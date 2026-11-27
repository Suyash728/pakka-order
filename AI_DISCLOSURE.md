# AI disclosure — Pakka Order

The Code to Cart rules allow AI tools. We list them here so judges can see what was AI-assisted.

## AI inside the product
| Use | Model / provider | Why |
|---|---|---|
| COD risk reasons (JSON) | Groq `openai/gpt-oss-120b` (fallback Gemini `gemini-3.5-flash-lite`, local Qwen2.5-VL-7B) | Turn rule signals into plain-English reasons |
| Hinglish buyer and seller messages | Groq `openai/gpt-oss-20b` (same fallbacks) | Vernacular copy |
| Proof-of-Item audit (vision, JSON) | Gemini `gemini-3.8-flash` (fallbacks as above) | Read tag, check gesture, list wear signs |

Decisions (ship / block / approve / hold) are made by deterministic rules, not by a model.

## AI used to build it
| Tool | Who | Used for |
|---|---|---|
| Antigravity CLI | Suyash Satish Kerkar | Backend, agent pipelines, tests |
| Antigravity IDE | Vaishnavi Rawat | Frontend components, tests |
| Claude | Team | Planning, contract files, pitch deck draft |
| Gamma | Team | Round 1 deck layout |

All code was written during the buildathon (28–29 Nov 2026). Synthetic data and our own photos only.
