# Session log — 2026-06-09/10: Vercel deploy, storage, error page, Summary

Continuation notes so this can be picked up from another machine. Branch:
`feat/section-boundary-experiment`. Everything below is committed and pushed.

## What shipped this session

1. **GitHub repo** — created private `0xuck/hawke`, pushed `main` + the feature branch.
2. **Report storage → Vercel Blob** (`feat(storage)…`):
   - On a successful scan, only the final `report.json` is persisted to Blob under
     `hawke/<host>/<stamp>/report.json`; revisitable at `/report/<host>/<stamp>`
     (new dynamic route). Helpers in `lib/storage/report-key.ts`, store in
     `lib/storage/report-store.ts`.
   - All `JobStore` disk writes (raw HTML, prompts, crops, screenshots) are now gated
     behind a dev flag — kept locally for the section-boundary harness / `/compare`,
     never written in production. Force-on with `HAWKE_DEBUG_ARTIFACTS=1`.
   - Permalink is emitted on the SSE `complete` event and threaded through client state.
   - `.vercelignore` excludes `/data`; `next.config.ts` `outputFileTracingExcludes`
     keeps the 600MB+ `data/` tree out of every function trace.
   - Blob store `hawke-reports` (public) is provisioned; `BLOB_READ_WRITE_TOKEN` is set
     on all envs.
3. **Single error screen** (`feat(error)…`, Figma 199714-1439) — `components/redesign/error-page.tsx`.
   Every pipeline `ErrorCode` now maps to a 4-digit code + terse reason via `ERROR_DISPLAY`
   in `lib/errors.ts` (01xx input · 02xx page access · 03xx scraper · 04xx analyzer ·
   05xx pipeline · 09xx unknown). Preview at `/redesign/error?code=…`.
4. **Executive Summary** (`feat(report)…`, Figma 199689-448) — slice-vision now returns
   `executive_summary` (macro 2-4 sentence verdict); rendered as a "Summary" block above
   "Top Findings" in the overall box. `OutputBox` gained a `suggestionsTitle` prop.
   Firecrawl/DOM-sections paths leave it empty and render the prior box unchanged.

## Deployment state

- **Live + public**: `https://hawke-two.vercel.app` (Vercel project `hawke`, Hobby plan,
  region iad1). Vercel Authentication (`ssoProtection`) is disabled so it's publicly reachable.
- Production env vars: `ANTHROPIC_API_KEY`, `FIRECRAWL_API_KEY`, `BLOB_READ_WRITE_TOKEN`.
- The deployed homepage uses `engine = 'playwright'` (`app/page.tsx`).
- CLI quirk: this machine's `vercel` is v52 and labels `BLOCKED`/some states as `UNKNOWN`.
  Read true deploy state from the API: `GET /v13/deployments/<host>` → `readyState`.

## THE open problem (parked) — Playwright/Chromium on Vercel

Decision: **the heavy scraping will move to the user's own server**; revisit together.
We took the `@sparticuz/chromium` route a long way and peeled back many layers — keep this
diagnosis for whatever continuation we pick:

Fixes already in place (all committed), in order discovered:
1. Git-author block — Vercel `BLOCKED` deployments with `TEAM_ACCESS_REQUIRED` because
   commit author was `ukochan@192.168.1.53`. Fixed by setting `git config user.email
   ugurcankochan@gmail.com` and re-authoring HEAD. **The local git identity is the cause —
   keep the email set on any machine that deploys.**
2. Function size — `data/` tracing blew past 300MB → `outputFileTracingExcludes`.
3. `sharp` — prebuilt-on-macOS shipped the darwin binary; the **remote** build installs the
   correct linux-arm64 one. (We switched from `--prebuilt` to remote `vercel --prod`.)
4. `playwright-core/browsers.json` missing from trace → `outputFileTracingIncludes` for
   `/api/analyze` (alongside `@sparticuz/chromium/**`).
5. `--single-process` → browser launched then died instantly ("Target closed"). Removed it.
6. GPU on → `page.screenshot()` crashed in swiftshader ("SharedImageManager::ProduceMemory:
   non-existent mailbox"). Set `setGraphicsMode=false` + `--disable-gpu/--disable-gpu-compositing`.

Remaining wall (NOT solved — this is why we're parking):
- With GPU disabled, software-rendering a **full-page** screenshot of a tall page
  (stripe.com) exceeds even a 120s timeout.
- Heavy JS pages (linear.app) crash the browser outright: `page.content: Target crashed`
  (renderer OOM / stability) at ~21s.
- Net: serverless headless Chromium is too slow/unstable for this app's full-scroll +
  full-page-screenshot scrape. Not a one-flag fix.

### Two viable continuations
- **(User's plan) Move scraping to own server** — run the existing Playwright `scrape-playwright.ts`
  on a real box; the Vercel app calls it. Keeps capture quality.
- **Firecrawl (Option A, fallback)** — `lib/pipeline/scrape.ts` (Firecrawl) already produces
  `screenshotFull`, which is exactly what `runSliceVision` needs. Slice-vision is coupled to
  Playwright only by the `if (engine === 'playwright')` branch in
  `lib/pipeline/orchestrator.ts`. Decoupling that + flipping `ENGINE` in `app/page.tsx` to
  `'firecrawl'` would run the same slice-vision analysis without any browser on Vercel.
  Trade-off: lower capture fidelity on lazy-load / inner-scroll SPA pages (Firecrawl can mis-
  capture very tall pages — see the `capContentHeight` note in `scrape.ts`).

## Debug aid left in the code
- `orchestrator.ts` adds a `debug` field to the SSE `error` event **only when
  `HAWKE_DEBUG_ERRORS=1`**. The env var was removed from production at end of session to avoid
  leaking stack traces on the public site; re-add it to debug.

## Local note
- Local dev still uses the full `playwright` package + its installed Chromium and works fine.
- `data/jobs/*` is local-only debug output (gitignored). One local `report.json` had a
  `summary` injected by hand to screenshot the new Summary block — harmless local data.
