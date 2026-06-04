# Section Visuals — Design Spec

**Date:** 2026-06-04

## Goal

In the report's **Sections** area, show a cropped screenshot of each detected
section alongside its scores and notes, so the user can see the part of the page
each analysis refers to.

## Background / current state

- Each job captures **one** screenshot via Firecrawl (`lib/pipeline/scrape.ts`,
  `formats: ['html', 'screenshot']`). Observed saved screenshots are **1920×1080
  viewport-only** — they only contain the top fold, not the full page.
- Sections are detected by Claude (content + UI/UX prompts) in reading order.
  There is **no positional/coordinate data** for sections today.
- `report.screenshotUrl` is the Firecrawl CDN URL; `report.sections` is an array
  of `MergedSection` (`name`, `role`, `content`, `uiux | null`, positives,
  negatives, suggestions).

Two consequences drive this design: (1) we need a **full-page** screenshot so
sections below the fold exist in the image, and (2) we need each section's
**vertical extent** within that image to crop it.

## Approach (chosen)

**Claude estimates a normalized vertical band per section; the client crops the
single full-page screenshot via CSS.** No per-section re-capture. The full-page
screenshot is used for **both** the UI/UX analysis (Claude now sees the whole
page, not just the fold — a latent improvement) and for the crops.

### 1. Capture — `lib/pipeline/scrape.ts`

- Switch the screenshot format to **full page**. With `@mendable/firecrawl-js`
  v4 this is `formats: ['html', { type: 'screenshot', fullPage: true }]` (exact
  option shape to be confirmed against installed SDK types during planning).
- After fetching the screenshot Buffer, parse the **PNG dimensions** from the
  IHDR header (width = bytes 16–20 big-endian, height = 20–24). Add
  `screenshotWidth` and `screenshotHeight` to `ScrapedPage`.
- All three prompts already receive `scraped.screenshot`, so they automatically
  get the full-page image — no other change to identity/content calls.

### 2. Region estimation — `lib/prompts/uiux.ts` + `lib/schemas/report.ts`

- Extend `UIUXSectionScore` with `region: { top: number, bottom: number } | null`
  where `top`/`bottom` are fractions of full page height in `[0, 1]`,
  `top < bottom`. Nullable so Claude may omit when unsure.
- Update `UIUX_SYSTEM`: for each section visible in the screenshot, also return
  its vertical extent as `region.top`/`region.bottom` (0 = very top of the
  full-page image, 1 = very bottom). If a section's position is unclear, set
  `region` to null.

### 3. Merge + report — `lib/pipeline/report.ts` + `lib/schemas/report.ts`

- `mergeSections` carries the matched UI/UX section's `region` onto the merged
  section. Add `region: { top, bottom } | null` to `MergedSection`.
- Add `screenshotWidth` and `screenshotHeight` to the `Report` schema and
  populate them in `buildReport` from the scraped values.

### 4. UI — `components/report/section-card.tsx`

- At the **top** of each section card, render a cropped preview of the full-page
  screenshot showing only the section's band, at card width with a reasonable
  max-height, scores/tabs below.
- Pure-CSS, aspect-correct crop (no client measurement needed because the image
  aspect ratio comes from the report):
  - Outer wrapper: `position: relative; width: 100%; overflow: hidden;`
    `padding-top: (bottom − top) · (H / W) · 100%`.
  - Inner `<img width:100%>`: `position: absolute; top: −(top · (H / W) · 100%)`.
- Extract the math into a pure helper `computeCropStyle(top, bottom, aspect)`
  returning `{ paddingTop: string, imgTop: string }` for unit testing.
- **Graceful fallback:** render the crop only when `region` is present and valid
  (`0 ≤ top < bottom ≤ 1`) and `screenshotWidth/Height` are positive. Otherwise
  the card renders exactly as today (no image).

### Data flow

```
Firecrawl fullPage screenshot ──► scraped.screenshot (+ width/height)
        │                               │
        ├─► uiux prompt (sees full page) ─► UIUXSectionScore.region {top,bottom}
        │                               │
        └─► report.screenshotUrl ───────┘
                    │
            buildReport: mergeSections carries region; report carries W/H
                    │
            SectionCard: computeCropStyle(top, bottom, H/W) → CSS crop
```

## Testing

- `computeCropStyle(top, bottom, aspect)` — pure function, unit tests
  (representative bands, clamping/invalid input behavior).
- PNG dimension parser — unit test on a known PNG header.
- `mergeSections` — assert `region` is carried from the UI/UX section and is
  `null` when unmatched.
- Manual: run a full analysis, confirm each section card shows the correct slice;
  confirm graceful fallback when `region` is null.

## Trade-offs / notes

- Full-page screenshots increase Firecrawl and vision token cost; very long pages
  are downscaled by Anthropic vision (adequate for preview thumbnails and still a
  net gain for analysis, which previously saw only the fold).
- Region estimates are approximate (Claude eyeballing); the fallback keeps the UI
  correct when an estimate is missing or invalid.
- The header's full screenshot is unchanged; section visuals are crops of it.

## Out of scope

- Server-side image cropping into per-section PNG files.
- Per-section re-screenshotting via CSS selectors.
- Pixel-perfect section boundaries.
