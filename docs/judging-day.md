# J. Judging-day checklist (online)

Format of the final presentation is announced on Discord — check it on 28–29 Nov and adjust.

## 30 minutes before
- [ ] Wired Ethernet if possible; phone hotspot ready as backup.
- [ ] Warm everything: open `<render>/health`, the Vercel URL, and run **Load sample day** once
      (wakes Render, primes the cache so sample cases are instant).
- [ ] Check `/health` shows groq + gemini up. If a tier is down, know the fallback path works.
- [ ] Fresh browser profile, logged out, zoom 125%, one window only, notifications off (OS + Discord + phone).
- [ ] Sample photos for PO-0402 / PO-0404 in an easy-to-reach folder for the live upload.
- [ ] Backup demo video open in a separate tab and on the phone.
- [ ] Local fallback ready: backend on 8001 + vLLM Qwen2.5-VL on 8000 (Privacy Mode run done once today).

## During
- Share one window, not the whole screen.
- Follow the 90-second script in `docs/submission-pack.md`; Suyash drives, Vaishnavi narrates (or the reverse — rehearsed twice).
- If anything hangs > 10 s: say "this is the fallback path", switch to the cached sample case or the backup video.
- Keep the 8 Q&A answers open in a second monitor/phone.

## After
- [ ] Post the live link, repo and video in the Discord thread if asked.
- [ ] Don't redeploy until results (30 Nov) — judges may revisit the link.
