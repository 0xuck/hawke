# Section Visuals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a cropped screenshot of each detected section inside its section card in the report.

**Architecture:** Capture a full-page Firecrawl screenshot, have the UI/UX Claude pass return a normalized vertical band (`region.top`/`region.bottom`, 0–1) per section, carry that band + the screenshot's pixel dimensions onto the report, and crop the single full-page image client-side with a pure-CSS, width-relative `background-position` technique (no client-side measurement).

**Tech Stack:** Next.js 16 (App Router), TypeScript, `@mendable/firecrawl-js` v4, Vercel AI SDK v6 (`@ai-sdk/anthropic`, `claude-opus-4-8`), Zod v4, Vitest.

**Reference spec:** `docs/superpowers/specs/2026-06-04-section-visuals-design.md`

**Verified SDK facts (from installed types):**
- `@mendable/firecrawl-js@4.25.2`: the screenshot format object is `{ type: 'screenshot', fullPage?: boolean }`; `doc.screenshot?: string` is the returned URL.
- The CLI scripts do not auto-load `.env.local`; run them with `node --env-file=.env.local --import tsx <script>`.

---

## Task 1: PNG dimension reader

**Files:**
- Create: `lib/pipeline/png.ts`
- Test: `lib/pipeline/png.test.ts`

- [ ] **Step 1: Write the failing test**

`lib/pipeline/png.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { readPngDimensions } from './png';

// Minimal 1x1 PNG (width=1, height=1) — IHDR width at bytes 16-19, height 20-23.
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);

describe('readPngDimensions', () => {
  it('reads width and height from the IHDR header', () => {
    expect(readPngDimensions(PNG_1x1)).toEqual({ width: 1, height: 1 });
  });

  it('reads larger dimensions from a synthesized header', () => {
    const buf = Buffer.alloc(24);
    buf.writeUInt32BE(1920, 16);
    buf.writeUInt32BE(8000, 20);
    expect(readPngDimensions(buf)).toEqual({ width: 1920, height: 8000 });
  });

  it('returns zeros for a buffer too small to contain an IHDR', () => {
    expect(readPngDimensions(Buffer.alloc(10))).toEqual({ width: 0, height: 0 });
  });
});
```

- [ ] **Step 2: Run the test, confirm it fails**

```bash
pnpm test lib/pipeline/png.test.ts
```

Expected: FAIL — `./png` module not found.

- [ ] **Step 3: Implement `lib/pipeline/png.ts`**

```ts
/**
 * Reads pixel dimensions from a PNG buffer's IHDR chunk.
 * PNG layout: 8-byte signature, then IHDR length+type (8 bytes), then
 * width (4 bytes BE) at offset 16 and height (4 bytes BE) at offset 20.
 * Returns { width: 0, height: 0 } when the buffer is too small.
 */
export function readPngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24) return { width: 0, height: 0 };
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}
```

- [ ] **Step 4: Run the test, confirm it passes**

```bash
pnpm test lib/pipeline/png.test.ts
```

Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/png.ts lib/pipeline/png.test.ts
git commit -m "feat: add png dimension reader"
```

---

## Task 2: Crop math helper

**Files:**
- Create: `lib/client/crop.ts`
- Test: `lib/client/crop.test.ts`

This is the pure CSS math. With a `div` whose `background-size: 100% auto` (image
scaled to element width, so background height = `elementWidth * aspect`):
- The visible band height is `(bottom - top) * aspect` of the element width, so
  `padding-top: (bottom - top) * aspect * 100%`.
- `background-position-y` percentage `P` positions the image so the offset equals
  `P% * (elementHeight - bgHeight)`. Solving for showing the band start gives
  `P = top / (1 - (bottom - top)) * 100`. When the band spans the whole page
  (`bottom - top === 1`) the denominator is 0, so use `0%`.

- [ ] **Step 1: Write the failing test**

`lib/client/crop.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { computeCropStyle, isValidRegion } from './crop';

describe('isValidRegion', () => {
  it('accepts a well-ordered band inside [0,1]', () => {
    expect(isValidRegion({ top: 0.2, bottom: 0.4 })).toBe(true);
  });
  it('rejects null', () => {
    expect(isValidRegion(null)).toBe(false);
  });
  it('rejects top >= bottom', () => {
    expect(isValidRegion({ top: 0.5, bottom: 0.5 })).toBe(false);
    expect(isValidRegion({ top: 0.6, bottom: 0.4 })).toBe(false);
  });
  it('rejects out-of-range values', () => {
    expect(isValidRegion({ top: -0.1, bottom: 0.4 })).toBe(false);
    expect(isValidRegion({ top: 0.2, bottom: 1.2 })).toBe(false);
  });
});

describe('computeCropStyle', () => {
  it('computes padding and position for a middle band of a 5x-tall page', () => {
    // aspect H/W = 5, band top=0.2 bottom=0.4 (height 0.2)
    const out = computeCropStyle({ top: 0.2, bottom: 0.4 }, 5);
    expect(out.paddingTop).toBe('100%');          // 0.2 * 5 * 100
    expect(out.backgroundPositionY).toBe('25%');  // 0.2 / (1 - 0.2) * 100
  });

  it('uses 0% position when the band is the whole page', () => {
    const out = computeCropStyle({ top: 0, bottom: 1 }, 3);
    expect(out.paddingTop).toBe('300%');
    expect(out.backgroundPositionY).toBe('0%');
  });

  it('rounds to a stable precision', () => {
    const out = computeCropStyle({ top: 0.1, bottom: 0.3 }, 4);
    // padding: 0.2*4*100 = 80%; position: 0.1/(1-0.2)*100 = 12.5%
    expect(out.paddingTop).toBe('80%');
    expect(out.backgroundPositionY).toBe('12.5%');
  });
});
```

- [ ] **Step 2: Run the test, confirm it fails**

```bash
pnpm test lib/client/crop.test.ts
```

Expected: FAIL — `./crop` module not found.

- [ ] **Step 3: Implement `lib/client/crop.ts`**

```ts
export interface Region { top: number; bottom: number; }

export function isValidRegion(region: Region | null | undefined): region is Region {
  if (!region) return false;
  const { top, bottom } = region;
  if (!Number.isFinite(top) || !Number.isFinite(bottom)) return false;
  return top >= 0 && bottom <= 1 && top < bottom;
}

export interface CropStyle { paddingTop: string; backgroundPositionY: string; }

/**
 * Returns CSS for a div with `background-size: 100% auto` showing only the
 * vertical band [top, bottom] (fractions of full page height) of an image with
 * the given aspect ratio (height / width). Width-relative, no pixel measurement.
 */
export function computeCropStyle(region: Region, aspect: number): CropStyle {
  const band = region.bottom - region.top;
  const paddingTop = round(band * aspect * 100);
  const positionY = band >= 1 ? 0 : round((region.top / (1 - band)) * 100);
  return { paddingTop: `${paddingTop}%`, backgroundPositionY: `${positionY}%` };
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
```

- [ ] **Step 4: Run the test, confirm it passes**

```bash
pnpm test lib/client/crop.test.ts
```

Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/client/crop.ts lib/client/crop.test.ts
git commit -m "feat: add css crop math helper for section bands"
```

---

## Task 3: Schema extensions

**Files:**
- Modify: `lib/schemas/report.ts`

Add a nullable `region` to both `UIUXSectionScore` (what Claude returns) and
`MergedSection` (what the report carries), and screenshot pixel dimensions to
`Report`. `region` uses `.nullish()` so Claude may omit it without a schema error.

- [ ] **Step 1: Add a shared `Region` schema and put it on `UIUXSectionScore`**

In `lib/schemas/report.ts`, add above `UIUXSectionScore`:

```ts
export const Region = z.object({
  top: z.number().min(0).max(1),
  bottom: z.number().min(0).max(1),
});
```

Then change `UIUXSectionScore` from:

```ts
export const UIUXSectionScore = z.object({
  name: z.string(),
  uiux: ScoredItem,
});
```

to:

```ts
export const UIUXSectionScore = z.object({
  name: z.string(),
  uiux: ScoredItem,
  region: Region.nullish(),
});
```

- [ ] **Step 2: Add `region` to `MergedSection`**

Change `MergedSection` from:

```ts
export const MergedSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  uiux: ScoredItem.nullable(),
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});
```

to (add the `region` line):

```ts
export const MergedSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  uiux: ScoredItem.nullable(),
  region: Region.nullable(),
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});
```

- [ ] **Step 3: Add screenshot dimensions to `Report`**

In the `Report` object, change:

```ts
  url: z.string().url(),
  screenshotUrl: z.string(),
```

to:

```ts
  url: z.string().url(),
  screenshotUrl: z.string(),
  screenshotWidth: z.number(),
  screenshotHeight: z.number(),
```

- [ ] **Step 4: Add a `RegionT` type export**

At the bottom with the other type exports, add:

```ts
export type RegionT = z.infer<typeof Region>;
```

- [ ] **Step 5: Typecheck (expected to fail in callers — that's fine here)**

```bash
pnpm exec tsc --noEmit
```

Expected: errors in `lib/pipeline/report.ts` and `lib/pipeline/scrape.ts` callers
(missing `screenshotWidth`/`screenshotHeight`, `region`). Those are fixed in
Tasks 5–7. Do not fix unrelated code.

- [ ] **Step 6: Commit**

```bash
git add lib/schemas/report.ts
git commit -m "feat: add region and screenshot dimensions to report schemas"
```

---

## Task 4: UI/UX prompt returns section regions

**Files:**
- Modify: `lib/prompts/uiux.ts`

- [ ] **Step 1: Update `UIUX_SYSTEM` section instructions**

In `lib/prompts/uiux.ts`, replace step 2 of the `UIUX_SYSTEM` template:

```
2. For each section visible in the screenshot, return UI/UX score 1-10 with
   reasoning + recs. Use the calibration's expected_sections as your
   vocabulary; reuse those names to allow merging with the content analysis.
```

with:

```
2. For each section visible in the screenshot, return UI/UX score 1-10 with
   reasoning + recs. Use the calibration's expected_sections as your
   vocabulary; reuse those names to allow merging with the content analysis.
   Also return "region": the section's vertical extent in the full-page
   screenshot as { "top": <0-1>, "bottom": <0-1> }, fractions of the total
   image height (0 = very top, 1 = very bottom, top < bottom). If you cannot
   localize a section, set "region": null.
```

- [ ] **Step 2: Typecheck**

```bash
pnpm exec tsc --noEmit
```

Expected: same caller errors as Task 3 (prompt change is a string, no new errors).

- [ ] **Step 3: Commit**

```bash
git add lib/prompts/uiux.ts
git commit -m "feat: ask uiux prompt for per-section vertical regions"
```

---

## Task 5: Full-page screenshot + dimensions in scrape

**Files:**
- Modify: `lib/pipeline/scrape.ts`

- [ ] **Step 1: Add dimensions to the `ScrapedPage` interface**

Change:

```ts
export interface ScrapedPage {
  screenshot: Buffer;
  screenshotUrl: string;
  rawHtml: string;
  metadata: {
    title: string;
    description: string | null;
    ogDescription: string | null;
    sourceUrl: string;
  };
}
```

to:

```ts
export interface ScrapedPage {
  screenshot: Buffer;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  rawHtml: string;
  metadata: {
    title: string;
    description: string | null;
    ogDescription: string | null;
    sourceUrl: string;
  };
}
```

- [ ] **Step 2: Import the PNG reader**

At the top of `lib/pipeline/scrape.ts`, add after the existing imports:

```ts
import { readPngDimensions } from './png';
```

- [ ] **Step 3: Request a full-page screenshot**

In `firecrawlScrape`, change:

```ts
    const doc = await client().scrape(url, {
      formats: ['html', 'screenshot'],
      waitFor: waitForMs,
      timeout: SCRAPE_TIMEOUT_MS,
    });
```

to:

```ts
    const doc = await client().scrape(url, {
      formats: ['html', { type: 'screenshot', fullPage: true }],
      waitFor: waitForMs,
      timeout: SCRAPE_TIMEOUT_MS,
    });
```

- [ ] **Step 4: Read dimensions and return them from `postProcess`**

In `postProcess`, change the final return from:

```ts
  const screenshot = await fetchScreenshot(result.screenshotUrl);
  return {
    screenshot,
    screenshotUrl: result.screenshotUrl,
    rawHtml: result.html,
    metadata: {
      title: result.metadata?.title ?? '',
      description: result.metadata?.description ?? null,
      ogDescription: result.metadata?.ogDescription ?? null,
      sourceUrl: url,
    },
  };
```

to:

```ts
  const screenshot = await fetchScreenshot(result.screenshotUrl);
  const { width, height } = readPngDimensions(screenshot);
  return {
    screenshot,
    screenshotUrl: result.screenshotUrl,
    screenshotWidth: width,
    screenshotHeight: height,
    rawHtml: result.html,
    metadata: {
      title: result.metadata?.title ?? '',
      description: result.metadata?.description ?? null,
      ogDescription: result.metadata?.ogDescription ?? null,
      sourceUrl: url,
    },
  };
```

- [ ] **Step 5: Typecheck**

```bash
pnpm exec tsc --noEmit
```

Expected: remaining errors only in `lib/pipeline/report.ts`, `lib/pipeline/orchestrator.ts`, `scripts/analyze.ts`, `scripts/identity.ts` (consumers of `ScrapedPage`/`buildReport`). Fixed in Tasks 6–7.

- [ ] **Step 6: Commit**

```bash
git add lib/pipeline/scrape.ts
git commit -m "feat: capture full-page screenshot and record its dimensions"
```

---

## Task 6: Merge regions and carry dimensions in the report builder

**Files:**
- Modify: `lib/pipeline/report.ts`
- Test: `lib/pipeline/report.test.ts`

- [ ] **Step 1: Update the test first**

In `lib/pipeline/report.test.ts`, add a `region` to the first `sampleUiUx`
section so we can assert passthrough. Change:

```ts
  sections: [
    { name: 'hero',     uiux: { score: 8, reasoning: 'r', recommendations: [] } },
    { name: 'Pricing',  uiux: { score: 6, reasoning: 'r', recommendations: [] } },
  ],
```

to:

```ts
  sections: [
    { name: 'hero',     uiux: { score: 8, reasoning: 'r', recommendations: [] }, region: { top: 0, bottom: 0.25 } },
    { name: 'Pricing',  uiux: { score: 6, reasoning: 'r', recommendations: [] } },
  ],
```

Add a `mergeSections` region assertion. After the existing
`'returns uiux:null when no match'` test, add:

```ts
  it('carries region from the matched uiux section', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[0].region).toEqual({ top: 0, bottom: 0.25 });
  });

  it('sets region null when the section has no uiux match', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[1].region).toBeNull();
  });
```

In the `buildReport` test, add the two new required inputs. Change:

```ts
    const report = buildReport({
      jobId: 'abc',
      url: 'https://example.com',
      screenshotUrl: 'https://cdn/x.png',
      metadata: { title: 't', description: 'd' },
```

to:

```ts
    const report = buildReport({
      jobId: 'abc',
      url: 'https://example.com',
      screenshotUrl: 'https://cdn/x.png',
      screenshotWidth: 1920,
      screenshotHeight: 8000,
      metadata: { title: 't', description: 'd' },
```

And add an assertion at the end of that test, after the `cta_clarity` one:

```ts
    expect(report.screenshotWidth).toBe(1920);
    expect(report.sections[0].region).toEqual({ top: 0, bottom: 0.25 });
```

- [ ] **Step 2: Run the test, confirm it fails**

```bash
pnpm test lib/pipeline/report.test.ts
```

Expected: FAIL — `mergeSections` returns no `region`; `buildReport` input/output type mismatch.

- [ ] **Step 3: Update `mergeSections` to carry `region`**

In `lib/pipeline/report.ts`, change `mergeSections` from:

```ts
export function mergeSections(content: ContentSectionT[], uiux: UIUXSectionScoreT[]): MergedSectionT[] {
  const map = new Map(uiux.map((s) => [s.name.toLowerCase(), s.uiux]));
  return content.map((c) => ({
    name: c.name,
    role: c.role,
    content: c.content,
    uiux: map.get(c.name.toLowerCase()) ?? null,
    positives: c.positives,
    negatives: c.negatives,
    suggestions: c.suggestions,
  }));
}
```

to:

```ts
export function mergeSections(content: ContentSectionT[], uiux: UIUXSectionScoreT[]): MergedSectionT[] {
  const map = new Map(uiux.map((s) => [s.name.toLowerCase(), s]));
  return content.map((c) => {
    const match = map.get(c.name.toLowerCase());
    return {
      name: c.name,
      role: c.role,
      content: c.content,
      uiux: match?.uiux ?? null,
      region: match?.region ?? null,
      positives: c.positives,
      negatives: c.negatives,
      suggestions: c.suggestions,
    };
  });
}
```

- [ ] **Step 4: Update `BuildReportInput` and `buildReport`**

Change the `BuildReportInput` interface from:

```ts
export interface BuildReportInput {
  jobId: string;
  url: string;
  screenshotUrl: string;
  metadata: { title: string; description: string | null };
  calibration: CalibrationT;
  technical_metrics: TechnicalMetrics;
  content: ContentAnalysisT;
  uiux: UIUXAnalysisT;
}
```

to:

```ts
export interface BuildReportInput {
  jobId: string;
  url: string;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  metadata: { title: string; description: string | null };
  calibration: CalibrationT;
  technical_metrics: TechnicalMetrics;
  content: ContentAnalysisT;
  uiux: UIUXAnalysisT;
}
```

In `buildReport`, change:

```ts
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    metadata: input.metadata,
```

to:

```ts
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    screenshotWidth: input.screenshotWidth,
    screenshotHeight: input.screenshotHeight,
    metadata: input.metadata,
```

- [ ] **Step 5: Run the test, confirm it passes**

```bash
pnpm test lib/pipeline/report.test.ts
```

Expected: PASS (existing + 2 new region tests).

- [ ] **Step 6: Commit**

```bash
git add lib/pipeline/report.ts lib/pipeline/report.test.ts
git commit -m "feat: carry section region and screenshot dimensions through report builder"
```

---

## Task 7: Thread dimensions through orchestrator and CLI scripts

**Files:**
- Modify: `lib/pipeline/orchestrator.ts`
- Modify: `scripts/analyze.ts`
- Modify: `scripts/identity.ts`

- [ ] **Step 1: Pass dimensions in the orchestrator**

In `lib/pipeline/orchestrator.ts`, in the `buildReport({ ... })` call, change:

```ts
      jobId: store.jobId,
      url,
      screenshotUrl: scraped.screenshotUrl,
      metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
```

to:

```ts
      jobId: store.jobId,
      url,
      screenshotUrl: scraped.screenshotUrl,
      screenshotWidth: scraped.screenshotWidth,
      screenshotHeight: scraped.screenshotHeight,
      metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
```

- [ ] **Step 2: Fix `scripts/analyze.ts` — read dims and pass them**

In `scripts/analyze.ts`, add the import after the existing imports:

```ts
import { readPngDimensions } from '@/lib/pipeline/png';
```

Change the `ScrapedPage` literal from:

```ts
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    rawHtml,
```

to:

```ts
  const { width: shotW, height: shotH } = readPngDimensions(screenshot);
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    screenshotWidth: shotW,
    screenshotHeight: shotH,
    rawHtml,
```

Change the `buildReport({ ... })` call from:

```ts
    jobId,
    url: scraped.metadata.sourceUrl,
    screenshotUrl: meta.screenshotUrl ?? '',
    metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
```

to:

```ts
    jobId,
    url: scraped.metadata.sourceUrl,
    screenshotUrl: meta.screenshotUrl ?? '',
    screenshotWidth: shotW,
    screenshotHeight: shotH,
    metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
```

- [ ] **Step 3: Fix `scripts/identity.ts` — supply dims on the `ScrapedPage` literal**

In `scripts/identity.ts`, add the import after the existing imports:

```ts
import { readPngDimensions } from '@/lib/pipeline/png';
```

Change the `ScrapedPage` literal from:

```ts
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    rawHtml,
```

to:

```ts
  const { width: shotW, height: shotH } = readPngDimensions(screenshot);
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    screenshotWidth: shotW,
    screenshotHeight: shotH,
    rawHtml,
```

- [ ] **Step 4: Full typecheck — expected clean now**

```bash
pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 5: Run the full unit suite**

```bash
pnpm test
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add lib/pipeline/orchestrator.ts scripts/analyze.ts scripts/identity.ts
git commit -m "feat: pass screenshot dimensions into report from orchestrator and clis"
```

---

## Task 8: Render section crops in the SectionCard

**Files:**
- Modify: `components/report/section-card.tsx`

- [ ] **Step 1: Add a `SectionScreenshot` subcomponent and render it**

In `components/report/section-card.tsx`, add the imports at the top:

```tsx
import { computeCropStyle, isValidRegion } from '@/lib/client/crop';
import type { MergedSectionT } from '@/lib/schemas/report';
```

(If `MergedSectionT` is already imported, keep a single import.)

Change the component signature from:

```tsx
export function SectionCard({ section }: { section: MergedSectionT }) {
  return (
    <Card className="p-5">
```

to accept the screenshot context:

```tsx
interface SectionCardProps {
  section: MergedSectionT;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
}

function SectionScreenshot({ url, width, height, region }: {
  url: string; width: number; height: number; region: MergedSectionT['region'];
}) {
  if (!url || width <= 0 || height <= 0 || !isValidRegion(region)) return null;
  const { paddingTop, backgroundPositionY } = computeCropStyle(region, height / width);
  return (
    <div
      className="mb-4 w-full overflow-hidden rounded-md border border-neutral-200 bg-neutral-50"
      style={{ maxHeight: 320 }}
    >
      <div
        role="img"
        aria-label="Section screenshot"
        style={{
          width: '100%',
          paddingTop,
          backgroundImage: `url(${url})`,
          backgroundSize: '100% auto',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: `0 ${backgroundPositionY}`,
        }}
      />
    </div>
  );
}

export function SectionCard({ section, screenshotUrl, screenshotWidth, screenshotHeight }: SectionCardProps) {
  return (
    <Card className="p-5">
      <SectionScreenshot
        url={screenshotUrl}
        width={screenshotWidth}
        height={screenshotHeight}
        region={section.region}
      />
```

> Note: `maxHeight: 320` caps very tall bands; the inner div keeps the correct
> aspect via `padding-top`, and `overflow-hidden` on the outer wrapper clips the
> excess so the card stays compact.

- [ ] **Step 2: Pass screenshot props from `ReportView`**

In `components/report/report-view.tsx`, change:

```tsx
          {report.sections.map((s, i) => <SectionCard key={`${s.name}-${i}`} section={s} />)}
```

to:

```tsx
          {report.sections.map((s, i) => (
            <SectionCard
              key={`${s.name}-${i}`}
              section={s}
              screenshotUrl={report.screenshotUrl}
              screenshotWidth={report.screenshotWidth}
              screenshotHeight={report.screenshotHeight}
            />
          ))}
```

- [ ] **Step 3: Typecheck, lint, and test**

```bash
pnpm exec tsc --noEmit
pnpm lint
pnpm test
```

Expected: all clean/pass.

- [ ] **Step 4: Commit**

```bash
git add components/report/section-card.tsx components/report/report-view.tsx
git commit -m "feat: render cropped section screenshot in each section card"
```

---

## Task 9: Manual end-to-end validation

**Files:** none (validation only)

- [ ] **Step 1: Start the dev server**

```bash
pnpm dev
```

`.env.local` is auto-loaded by Next.js.

- [ ] **Step 2: Analyze a clear landing page**

Open `http://localhost:3000`, submit `stripe.com`, wait for the report.

Verify:
- The full-page screenshot in the header is now tall (whole page), not just the fold.
- Each section card shows a cropped image of roughly that section of the page.
- Sections whose `region` came back null (or unmatched UI/UX) show no image and
  render exactly as before — no broken/empty image box.
- Scores, tabs, and notes are unaffected.

- [ ] **Step 3: Inspect the persisted report for region data**

```bash
ls -t data/jobs/*/report.json | head -1 | xargs cat | python3 -m json.tool | grep -A3 '"region"' | head -20
```

Expected: several sections have `region` with `top`/`bottom` in [0,1]; some may be `null`.

- [ ] **Step 4: Commit a QA record (only if no code fixes were needed)**

```bash
git commit --allow-empty -m "chore: qa pass — section visuals render with graceful fallback"
```

If a fix was required, commit it as `fix: <description>` instead.

---

## Self-review notes

**Spec coverage:**
- Capture (full-page + PNG dims): Task 1 (reader), Task 5 (scrape).
- Region estimation (prompt + schema): Task 3 (schema), Task 4 (prompt).
- Merge + report (region passthrough, dimensions on report): Task 6; threaded in Task 7.
- UI crop (pure-CSS, fallback, helper): Task 2 (helper), Task 8 (render).
- Testing (computeCropStyle, PNG parser, mergeSections region): Tasks 1, 2, 6.
- Trade-off/fallback (graceful when region null/invalid): enforced in `isValidRegion` (Task 2) and `SectionScreenshot` guard (Task 8).

**Placeholder scan:** clean — every code step shows the exact before/after and full code.

**Type consistency:** `Region`/`RegionT`, `region` on `UIUXSectionScore` and `MergedSection`, `screenshotWidth`/`screenshotHeight` on `ScrapedPage`, `BuildReportInput`, and `Report` are named identically across Tasks 3, 5, 6, 7, 8. `computeCropStyle(region, aspect)` and `isValidRegion(region)` signatures match between Task 2 and Task 8. `readPngDimensions(buf)` returns `{ width, height }` consistently in Tasks 1, 5, 7.
