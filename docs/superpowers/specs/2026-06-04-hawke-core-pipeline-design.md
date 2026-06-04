# Hawke — Core Pipeline Design

**Date:** 2026-06-04
**Status:** Approved for implementation planning
**Source brief:** `HAWKE.md`

---

## 1. Overview

Hawke analyzes a single landing page and returns a structured quality report scoring it on **UI/UX** and **content** quality. A user pastes a URL; Hawke scrapes the page, runs it through an AI analysis pipeline, and renders a report.

This document specifies the **core pipeline only** — no auth, no payment, no tier system. The goal is a working end-to-end flow: `URL in → report out`.

### Scope

**In scope**
- URL input
- Scraping (screenshot + HTML + metadata) via Firecrawl
- HTML parsing for technical metrics via Cheerio
- AI analysis pipeline (3 chained Claude prompts)
- Report rendering (general score + section breakdown)
- Error handling for failed scrapes
- Filesystem-based job storage for debugging artifacts (local dev only)

**Out of scope (later phases)**
- Auth / magic link login
- Tier system
- Payment
- Saved report history with persistent storage
- Multi-page crawl
- Site-type pattern library
- Production deployment (Vercel serverless filesystem read-only)

---

## 2. Stack

| Layer | Choice | Reason |
|---|---|---|
| Framework | Next.js (App Router) | Brief requirement; route handlers for SSE |
| Language | TypeScript | Type safety for Claude JSON outputs |
| Package manager | pnpm | Fast, disk-efficient |
| Styling | Tailwind CSS v4 | Brief requirement |
| UI components | shadcn/ui | Polished base, full source control |
| Scraping | Firecrawl v2 API | Brief requirement; managed |
| LLM | Claude Opus 4.7 (`claude-opus-4-7`) | Highest quality vision + reasoning |
| LLM SDK | Vercel AI SDK (`@ai-sdk/anthropic`) | Native streaming + Zod-validated structured output |
| HTML parser | Cheerio | Brief requirement |
| Schema validation | Zod | Pairs with AI SDK `generateObject` |

**Env vars** (`.env.local`):
- `ANTHROPIC_API_KEY`
- `FIRECRAWL_API_KEY`

Both validated at startup via Zod (`lib/env.ts`).

---

## 3. Architecture

### 3.1 Request flow

```
Client (React)                    Server (Next.js route handler)
    │                                       │
    │  POST /api/analyze { url }            │
    ├──────────────────────────────────────►│
    │                                       │
    │  SSE stream open                      │
    │◄──────────────────────────────────────┤
    │                                       │
    │  event: scrape_done                   ├─ Firecrawl scrape
    │◄──────────────────────────────────────┤   (screenshot + html + metadata)
    │  event: parse_done                    ├─ Cheerio parser
    │◄──────────────────────────────────────┤   (technical metrics JSON)
    │  event: identity_done                 ├─ Claude Prompt 1
    │◄──────────────────────────────────────┤   (calibration)
    │  event: content_done                  ├─ Claude Prompt 2 ┐
    │  event: uiux_done                     ├─ Claude Prompt 3 ┘ (parallel)
    │◄──────────────────────────────────────┤
    │  event: complete { report }           │
    │◄──────────────────────────────────────┤
    │  stream close                         │
```

### 3.2 File structure

```
hawke/
├── app/
│   ├── page.tsx                      # URL input + analyze flow
│   ├── layout.tsx
│   ├── globals.css
│   └── api/
│       └── analyze/
│           └── route.ts              # POST → SSE stream
├── lib/
│   ├── env.ts                        # validated env vars (Zod)
│   ├── errors.ts                     # ErrorCode, PipelineError, USER_MESSAGES
│   ├── pipeline/
│   │   ├── orchestrator.ts           # SSE event emitter, runs 4 steps
│   │   ├── scrape.ts                 # Firecrawl client wrapper
│   │   ├── parse.ts                  # Cheerio parser → metrics JSON
│   │   └── analyze.ts                # 3 Claude prompts, parallel where applicable
│   ├── prompts/
│   │   ├── identity.ts               # Prompt 1
│   │   ├── content.ts                # Prompt 2
│   │   └── uiux.ts                   # Prompt 3
│   ├── schemas/
│   │   └── report.ts                 # Zod schemas
│   ├── storage/
│   │   └── job-store.ts              # filesystem artifact storage
│   ├── sse.ts                        # shared SSE encode/parse helpers
│   └── client/
│       ├── analyze-client.ts         # fetch + ReadableStream consumer
│       └── error-titles.ts           # ErrorCode → friendly title
├── components/
│   ├── url-input.tsx
│   ├── pipeline-progress.tsx
│   ├── screenshot-preview.tsx
│   ├── error-state.tsx
│   ├── score-badge.tsx
│   ├── findings.tsx
│   ├── report/
│   │   ├── report-view.tsx
│   │   ├── report-header.tsx
│   │   ├── overall-card.tsx
│   │   ├── calibration-card.tsx
│   │   ├── dimensions-grid.tsx
│   │   ├── section-card.tsx
│   │   ├── technical-metrics-panel.tsx
│   │   └── disclaimer.tsx
│   └── ui/                           # shadcn components
├── scripts/                          # CLI scripts for manual pipeline validation
│   ├── test-job-store.ts
│   ├── scrape.ts
│   ├── parse.ts
│   ├── identity.ts
│   └── analyze.ts
├── data/
│   └── jobs/                         # gitignored: per-job artifacts
├── docs/
│   └── superpowers/
│       └── specs/                    # this document
├── .env.local                        # gitignored
├── .env.example
├── .gitignore
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── HAWKE.md                          # source brief
```

---

## 4. Data flow

### 4.1 SSE event protocol

Single channel; events named `step` carry both progress and result. Terminal events are `complete` and `error`.

```
event: job_started
data: { "jobId": "2026-06-04T14-30-22_stripe-com", "url": "https://stripe.com" }

event: step
data: { "step": "scrape", "status": "started" }

event: step
data: {
  "step": "scrape",
  "status": "done",
  "durationMs": 3200,
  "preview": { "screenshotUrl": "...", "metadataTitle": "Stripe | Payments..." }
}

event: step
data: { "step": "parse", "status": "started" }

event: step
data: { "step": "parse", "status": "done", "durationMs": 120 }

event: step
data: { "step": "identity", "status": "started" }

event: step
data: { "step": "identity", "status": "done", "durationMs": 2800, "result": { /* Calibration */ } }

event: step
data: { "step": "content", "status": "started" }
event: step
data: { "step": "uiux", "status": "started" }

event: step
data: { "step": "content", "status": "done", "durationMs": 8200, "result": { /* ContentAnalysis */ } }
event: step
data: { "step": "uiux", "status": "done", "durationMs": 7100, "result": { /* UIUXAnalysis */ } }

event: complete
data: { "report": { /* Report */ } }
```

Error termination:
```
event: error
data: {
  "step": "scrape",
  "code": "BOT_PROTECTION",
  "message": "This site is bot-protected and can't be analyzed.",
  "retryable": false
}
```

### 4.2 Zod schemas (`lib/schemas/report.ts`)

```ts
const ScoredItem = z.object({
  score: z.number().int().min(1).max(10),
  reasoning: z.string(),
  recommendations: z.array(z.string()),
});

const Finding = z.object({
  priority: z.enum(["critical", "important", "improvement"]),
  text: z.string(),
});

const Calibration = z.object({
  site_type: z.string(),
  target_audience: z.string(),
  conversion_goal: z.string(),
  expected_patterns: z.array(z.string()),
  expected_sections: z.array(z.string()),
  confidence_score: z.number().min(0).max(1),
});

const ContentSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});

const ContentAnalysis = z.object({
  overall_content_score: z.number().int().min(1).max(10),
  funnel_logic: ScoredItem,
  message_hierarchy: ScoredItem,
  content_completeness: ScoredItem,
  sections: z.array(ContentSection),
  findings: z.array(Finding),
});

const UIUXAnalysis = z.object({
  overall_uiux_score: z.number().int().min(1).max(10),
  visual_hierarchy: ScoredItem,
  cta_clarity: ScoredItem,
  whitespace: ScoredItem,
  visual_consistency: ScoredItem,
  navigation: ScoredItem,
  sections: z.array(z.object({
    name: z.string(),
    uiux: ScoredItem,
  })),
  findings: z.array(Finding),
});

const TechnicalMetrics = z.object({
  heading_hierarchy: z.object({
    has_h1: z.boolean(),
    h1_count: z.number(),
    outline: z.array(z.object({ level: z.number(), text: z.string() })),
    is_logical: z.boolean(),
  }),
  color_contrast: z.object({
    samples: z.array(z.object({
      fg: z.string(), bg: z.string(), ratio: z.number(), passes_aa: z.boolean(),
    })),
    avg_ratio: z.number(),
    fail_count: z.number(),
  }),
  fonts: z.object({
    families: z.array(z.string()),
    sizes: z.array(z.number()),
  }),
  palette: z.object({
    colors: z.array(z.string()),
    count: z.number(),
  }),
  buttons: z.object({
    variants: z.number(),
    styles: z.array(z.string()),
  }),
});

const MergedSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  uiux: ScoredItem.nullable(),
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});

const Report = z.object({
  jobId: z.string(),
  url: z.string().url(),
  screenshotUrl: z.string().url(),
  metadata: z.object({
    title: z.string(),
    description: z.string().nullable(),
  }),
  calibration: Calibration,
  technical_metrics: TechnicalMetrics,
  overall: z.object({
    general_score: z.number().int().min(1).max(10),
    content_score: z.number().int().min(1).max(10),
    uiux_score: z.number().int().min(1).max(10),
    top_findings: z.array(Finding),
  }),
  sections: z.array(MergedSection),
  disclaimer: z.string(),
});
```

### 4.3 Section merge

Prompts 2 and 3 run in parallel and share section vocabulary via `Calibration.expected_sections`. After both return, the orchestrator merges:

```ts
function mergeSections(content: ContentSection[], uiux: UIUXSectionScore[]): MergedSection[] {
  const uiuxMap = new Map(uiux.map(s => [s.name.toLowerCase(), s.uiux]));
  return content.map(c => ({
    ...c,
    uiux: uiuxMap.get(c.name.toLowerCase()) ?? null,
  }));
}
```

When names don't align, the section renders with `uiux: null` and the UI shows "UI/UX score unavailable".

### 4.4 Overall score derivation

```ts
overall.content_score = round(contentAnalysis.overall_content_score)
overall.uiux_score    = round(uiuxAnalysis.overall_uiux_score)
overall.general_score = round((content_score + uiux_score) / 2)
overall.top_findings  = take(
  [...contentAnalysis.findings, ...uiuxAnalysis.findings]
    .sort(byPriority),  // critical > important > improvement
  5
)
```

---

## 5. Pipeline internals

### 5.1 Scrape (`lib/pipeline/scrape.ts`)

Constants:
- `SCRAPE_TIMEOUT = 30_000` ms
- `MIN_HTML_LENGTH = 5_000` chars
- Bot protection HTML signatures: `/just a moment|attention required|cloudflare|hcaptcha|cf-browser-verification/i`

Algorithm:
1. Validate and normalize URL (block localhost, private IPs)
2. Call Firecrawl `/v2/scrape` with `formats: ['html', 'screenshot']`, `waitFor: 2000`, `timeout: SCRAPE_TIMEOUT`
3. If HTTP 403 or HTML matches captcha signatures with small size → `BOT_PROTECTION`
4. If page has password input + login title hints / sparse content → `LOGIN_WALL`
5. If `html.length < MIN_HTML_LENGTH`, retry once via Interact API:
   - Start session
   - Scroll 2000px + wait 1500ms
   - Re-fetch
   - **Always** close session via `DELETE /v2/scrape/{id}/interact` (try/finally)
   - If still sparse → `CONTENT_TOO_SPARSE`
6. Return `{ screenshot, html, metadata }`

### 5.2 Parser (`lib/pipeline/parse.ts`)

`strip(rawHtml)`:
- Remove: `script`, `style`, `noscript`, `svg`, `link[rel="preload"]`
- Remove inline event handlers (`onclick`, `onload`, `onerror`)
- Remove tracking attributes (`data-track*`, `data-analytics*`)

`extractMetrics(strippedHtml)` returns:

1. **Heading hierarchy** — DOM walk, build outline, check `has_h1`, `h1_count`, and whether levels stay monotonic (no skips like h1 → h3).
2. **Color contrast** — Extract explicit `color` + `background-color` declarations from inline styles and `<style>` blocks. For each sample compute WCAG contrast ratio. Limited by absence of CSS computation; Tailwind/CSS-in-JS sites produce few samples. This metric is a supporting signal — final contrast judgment comes from Claude Prompt 3 (vision).
3. **Fonts** — Collect distinct `font-family` and `font-size` declarations.
4. **Palette** — Collect all color references, cluster near-duplicates (LAB color space, threshold ~10), report up to 20 distinct.
5. **Buttons** — Find `<button>`, `[role="button"]`, `a.btn`, `a.button`. Hash each by `class + style` signature, report distinct count.

### 5.3 Claude prompts

All three use `generateObject` from Vercel AI SDK with:
- Model: `anthropic('claude-opus-4-7')`
- Schema: corresponding Zod schema
- `maxRetries: 2`

**Prompt 1 — Identity / Calibration** (`lib/prompts/identity.ts`)

System message:
```
You are a web design analyst. Your job is to identify what kind of landing
page this is, who it's for, and what user action it drives. You are NOT
critiquing the page yet — this is calibration.

Respond with strict JSON matching the schema:
- site_type: 3-6 word category (e.g. "developer-focused SaaS landing")
- target_audience: 1-2 sentences describing who the page is built for
- conversion_goal: primary action the page drives (e.g. "start free trial")
- expected_patterns: 3-7 patterns this page type typically has
- expected_sections: 4-8 standard section names in reading order
  (e.g. ["Hero", "Social Proof", "Features", "Pricing", "FAQ", "Footer CTA"])
- confidence_score: 0.0-1.0 — how clearly the page fits this classification

If the page is ambiguous, lower confidence_score and pick the most likely
type. Never refuse or ask for clarification.
```

User message (text): URL + metadata + technical metrics summary + first ~6KB of stripped HTML. Plus screenshot as image.

**Prompt 2 — Flow & content analysis** (`lib/prompts/content.ts`)

System message:
```
You are a content & flow analyst. You evaluate the page against the
calibration provided.

CRITICAL — DO NOT flag as defects:
- Edge-clipped cards, faded overlays, half-visible elements may be carousels
  or scroll-revealed content. Treat them as intentional unless clearly broken.
- Hover states, scroll animations, and parallax are not visible in a static
  capture. Do not infer they are missing.

Your task:
1. Detect the page's sections in reading order. Use the calibration's
   expected_sections as your vocabulary. Add any extra sections you find,
   but reuse existing names where possible to allow cross-analysis alignment.

2. For each section, return:
   - score (1-10 integer): content quality
   - reasoning (1-3 sentences)
   - recommendations (0-3 concrete, actionable items)
   - positives (+): what works
   - negatives (-): what doesn't
   - suggestions (→): what could be added or changed

3. Score overall content dimensions (1-10 each, with reasoning + recs):
   - funnel_logic: does the section ordering build toward conversion_goal?
   - message_hierarchy: does the primary message land first and loudest?
   - content_completeness: does the page deliver what expected_patterns promise?

4. Surface 3-7 cross-section findings tagged: critical | important | improvement.

Output strict JSON per the schema. All scores are integers 1-10.
```

User message (text): calibration JSON + technical metrics JSON + full stripped HTML. Plus screenshot as image.

**Prompt 3 — UI/UX analysis** (`lib/prompts/uiux.ts`)

System message:
```
You are a UI/UX analyst. You evaluate the page's visual design against the
calibration provided.

CRITICAL — DO NOT flag as defects:
- Edge-clipped cards, faded overlays, half-visible elements may be carousels
  or scroll-revealed content. Treat them as intentional unless clearly broken.
- Hover states, scroll animations, and parallax are not visible in a static
  capture. Do not infer they are missing.

Your task:
1. Score these UI/UX dimensions (1-10 integer, with reasoning + 0-3 recs):
   - visual_hierarchy: does the eye know where to go first?
   - cta_clarity: are primary actions visually unmistakable?
   - whitespace: breathing room, density balance
   - visual_consistency: typography, color, spacing patterns
   - navigation: clarity and discoverability

2. For each section visible in the screenshot, return UI/UX score 1-10 with
   reasoning + recs. Use the calibration's expected_sections as your
   vocabulary; reuse those names to allow merging with the content analysis.

3. Surface 3-7 visual findings tagged: critical | important | improvement.

Output strict JSON per the schema. All scores are integers 1-10.
```

User message (text): calibration JSON. Plus screenshot as image. **No HTML** — UI/UX evaluation is purely visual.

### 5.4 Orchestrator (`lib/pipeline/orchestrator.ts`)

Exposes an async generator `runPipeline(url): AsyncGenerator<SseEvent>` consumed by the API route. Wraps every step with overall pipeline abort signal:

```ts
const PIPELINE_TIMEOUT_MS = 120_000;
const aborter = new AbortController();
const timeoutId = setTimeout(() => aborter.abort(), PIPELINE_TIMEOUT_MS);

try {
  // ...each async call receives aborter.signal
} finally {
  clearTimeout(timeoutId);
}
```

Sequence:
1. `validateAndNormalizeUrl(url)`
2. `JobStore.init(url)` → emit `job_started`
3. emit `step:scrape:started`, run `scrape()`, write to store, emit `step:scrape:done`
4. emit `step:parse:started`, run `strip + extractMetrics`, write to store, emit `step:parse:done`
5. emit `step:identity:started`, run Prompt 1, write to store, emit `step:identity:done`
6. emit `step:content:started` + `step:uiux:started`, run Prompts 2 & 3 in `Promise.all`, write each as it resolves, emit `done` events
7. `buildReport`, write `report.json`, `finalize('success')`, emit `complete`
8. On any thrown `PipelineError`: `finalize('error', err)`, emit `error` event

---

## 6. Job storage

Every analysis writes all intermediate artifacts to `data/jobs/<job_id>/` for debugging and prompt iteration. The `data/` directory is gitignored.

### 6.1 Job ID format

`<ISO-timestamp>_<url-slug>` — e.g. `2026-06-04T14-30-22_stripe-com`. Sortable chronologically + human-readable.

### 6.2 Directory layout

```
data/jobs/2026-06-04T14-30-22_stripe-com/
├── meta.json                       # { url, jobId, startedAt, finishedAt, status, error? }
├── 01-scrape/
│   ├── screenshot.png              # binary screenshot fetched from Firecrawl URL
│   ├── raw.html                    # untouched HTML from Firecrawl
│   ├── stripped.html               # post-strip HTML
│   └── metadata.json
├── 02-parse/
│   └── metrics.json
├── 03-prompts/
│   ├── 1-identity/
│   │   ├── request.json            # system + user (text), screenshot referenced by path
│   │   └── response.json
│   ├── 2-content/
│   │   ├── request.json
│   │   └── response.json
│   └── 3-uiux/
│       ├── request.json
│       └── response.json
└── report.json                     # final merged report
```

### 6.3 `JobStore` interface

```ts
class JobStore {
  readonly jobId: string;
  readonly rootDir: string;

  static init(url: string): Promise<JobStore>;
  writeScrape(scraped: ScrapedPage, strippedHtml: string): Promise<void>;
  writeMetrics(metrics: TechnicalMetrics): Promise<void>;
  writePrompt(
    name: 'identity' | 'content' | 'uiux',
    request: { system: string; user: string; screenshotPath: string },
    response: unknown
  ): Promise<void>;
  writeReport(report: Report): Promise<void>;
  finalize(status: 'success' | 'error', error?: PipelineError): Promise<void>;
}
```

### 6.4 Partial failure preservation

On error, artifacts produced before the failure are kept. `meta.json` records the error code, step, and cause. Allows replaying the failed step in isolation.

### 6.5 Production migration path (out of scope)

Future toggle: `JOB_STORAGE=fs|blob|none`. `blob` would write to Vercel Blob; `none` for serverless deployments without persistence. The `JobStore` interface stays the same; only the implementation swaps.

---

## 7. Report UI

### 7.1 Page states

A single route (`app/page.tsx`) cycles through:
- `idle` — URL input form
- `analyzing` — pipeline progress + early previews
- `complete` — full report
- `error` — error state with retry/reset CTAs

Page refresh resets state. From `complete` or `error`, an "Analyze another page" button returns to `idle`.

### 7.2 Component hierarchy

```
<AnalyzePage>                              # Client component, useReducer
├── <UrlInputForm onSubmit={analyze} />    # idle only
│
├── <PipelineProgress steps={steps} />     # analyzing only
│   ├── <StepRow step="scrape" status />
│   ├── <StepRow step="parse" status />
│   ├── <StepRow step="identity" status />
│   ├── <StepRow step="content" status />
│   ├── <StepRow step="uiux" status />
│   └── <ScreenshotPreview url={...} />    # appears after scrape_done
│
├── <ReportView report={report} />         # complete only
│   ├── <ReportHeader>                     # url, timestamp, jobId, site type chip, thumbnail
│   ├── <OverallCard>                      # general/content/uiux scores + top findings
│   ├── <CalibrationCard collapsible />    # site_type, audience, goal, patterns
│   ├── <DimensionsGrid>                   # 8 dimension cards
│   ├── <SectionsList>
│   │   └── <SectionCard section={...} />  # tabs: Content | UI/UX | Notes
│   ├── <TechnicalMetricsPanel collapsible />
│   └── <Disclaimer />                     # static-capture caveat
│
└── <ErrorState code message />            # error only
```

shadcn components used: `Card`, `Badge`, `Tabs`, `Collapsible`, `Progress`, `Alert`, `Button`, `Input`, `Skeleton`, `Separator`.

### 7.3 Client-side streaming state machine

```ts
type AnalysisState =
  | { status: 'idle' }
  | { status: 'analyzing'; jobId: string; url: string;
      steps: Record<StepName, StepState>;
      partial: { calibration?: Calibration; content?: ContentAnalysis;
                 uiux?: UIUXAnalysis; screenshotUrl?: string } }
  | { status: 'complete'; report: Report }
  | { status: 'error'; code: ErrorCode; message: string; step?: StepName };

type StepState = { status: 'pending' | 'started' | 'done'; durationMs?: number };

type Action =
  | { type: 'submit'; url: string }
  | { type: 'job_started'; jobId: string; url: string }
  | { type: 'step_started'; step: StepName }
  | { type: 'step_done'; step: StepName; durationMs: number; result?: unknown; preview?: any }
  | { type: 'complete'; report: Report }
  | { type: 'error'; code: ErrorCode; message: string; step?: StepName }
  | { type: 'reset' };
```

Streaming consumption uses `fetch` + `ReadableStream` (POST body requires non-EventSource approach):

```ts
async function startAnalysis(url: string, dispatch: Dispatch<Action>) {
  dispatch({ type: 'submit', url });
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!res.ok || !res.body) throw new Error('Request failed');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, remaining } = parseSseBuffer(buffer);
    buffer = remaining;
    for (const ev of events) dispatch(sseEventToAction(ev));
  }
}
```

### 7.4 Score visualization

Color scale (Tailwind):
- 9–10 → `emerald-500`
- 7–8 → `green-500`
- 5–6 → `amber-500`
- 3–4 → `orange-500`
- 1–2 → `red-500`

`<ScoreBadge>` sizes: `xl` (overall, 96px), `lg` (content/uiux summary, 64px), `md` (section, 40px), `sm` (inline, 24px). Each renders a large numeric, `/10` subtext, label, and colored ring.

Finding priority badges:
- `critical` → red filled
- `important` → amber filled
- `improvement` → blue outline

### 7.5 UX details

- Scrape: spinner + label ~3-5s
- Parse: sub-second, tick passes through quickly
- Identity: ~3-5s; site_type chip appears in header on completion
- Content + UI/UX: parallel rows; each result lands in partial report as it returns
- Screenshot preview slides in immediately after scrape completes
- `complete` event: 200ms cross-fade from progress to report view
- Error: Alert with code-specific title + retry (if retryable) + reset CTAs

---

## 8. Error handling

### 8.1 Error categories

| Category | Examples | Behavior |
|---|---|---|
| User-actionable | Bot protection, login wall, invalid URL | Specific message; no retry |
| Transient | Claude rate limit, 5xx, scrape timeout | AI SDK auto-retry then user retry button |
| Programming | Schema mismatch, unexpected exception | Generic message; full detail in job folder |

### 8.2 `ErrorCode` enum

```ts
export enum ErrorCode {
  INVALID_URL           = 'INVALID_URL',
  UNREACHABLE_URL       = 'UNREACHABLE_URL',
  BOT_PROTECTION        = 'BOT_PROTECTION',
  LOGIN_WALL            = 'LOGIN_WALL',
  CONTENT_TOO_SPARSE    = 'CONTENT_TOO_SPARSE',
  SCRAPE_TIMEOUT        = 'SCRAPE_TIMEOUT',
  FIRECRAWL_API_ERROR   = 'FIRECRAWL_API_ERROR',
  CLAUDE_API_ERROR      = 'CLAUDE_API_ERROR',
  CLAUDE_RATE_LIMIT     = 'CLAUDE_RATE_LIMIT',
  CLAUDE_SCHEMA_INVALID = 'CLAUDE_SCHEMA_INVALID',
  PIPELINE_TIMEOUT      = 'PIPELINE_TIMEOUT',
  UNKNOWN               = 'UNKNOWN',
}
```

### 8.3 User-facing messages

```ts
export const USER_MESSAGES: Record<ErrorCode, string> = {
  INVALID_URL:           "That doesn't look like a valid URL. Try something like https://example.com",
  UNREACHABLE_URL:       "We couldn't reach that URL. Check the spelling and try again.",
  BOT_PROTECTION:        "This site is bot-protected and can't be analyzed.",
  LOGIN_WALL:            "This page requires login and can't be accessed.",
  CONTENT_TOO_SPARSE:    "We couldn't load enough content from this page to analyze.",
  SCRAPE_TIMEOUT:        "This site loads too slowly; analysis cancelled.",
  FIRECRAWL_API_ERROR:   "Our scraping service is having trouble. Please try again in a moment.",
  CLAUDE_API_ERROR:      "Our analysis service is having trouble. Please try again in a moment.",
  CLAUDE_RATE_LIMIT:     "We've hit a rate limit. Please wait a minute and try again.",
  CLAUDE_SCHEMA_INVALID: "We got an unexpected response from the analyzer. Please retry.",
  PIPELINE_TIMEOUT:      "Analysis took too long and was cancelled.",
  UNKNOWN:               "Something went wrong. Please try again.",
};
```

### 8.4 Pre-flight URL validation

- Reject non-`http`/`https` schemes
- Reject localhost, `127.0.0.1`, `0.0.0.0`, `::1`
- Reject private IP ranges (`10.`, `192.168.`, `172.16-31.`) — SSRF hygiene

### 8.5 Detection thresholds

| Detection | Trigger |
|---|---|
| `INVALID_URL` | Pre-flight URL validation rejects scheme, localhost, or private IP |
| `UNREACHABLE_URL` | Firecrawl returns DNS / connection error before any HTTP exchange |
| `BOT_PROTECTION` | HTTP 403 OR HTML matches captcha regex AND `html.length < 20_000` |
| `LOGIN_WALL` | Has `input[type="password"]` AND (title matches login regex OR body text < 500 chars) |
| `CONTENT_TOO_SPARSE` | `html.length < 5_000` even after Interact scroll retry |
| `SCRAPE_TIMEOUT` | Firecrawl call > 30s |
| `FIRECRAWL_API_ERROR` | Firecrawl returns non-403 4xx/5xx not handled above |
| `PIPELINE_TIMEOUT` | Entire pipeline > 120s |
| `CLAUDE_RATE_LIMIT` | Anthropic API returns 429 after AI SDK retries |
| `CLAUDE_API_ERROR` | Anthropic 5xx after AI SDK retries |
| `CLAUDE_SCHEMA_INVALID` | AI SDK `AI_NoObjectGeneratedError` after retries |

### 8.6 Retryability

- User-actionable codes → `retryable: false` (same URL produces same outcome)
- Infrastructure codes → `retryable: true` (transient)
- Client renders Retry button only when `retryable: true`; reset/"Try another URL" always shown

### 8.7 Logging

Pipeline emits one structured `console.log` line per step:
```
[14:30:22] job=2026-06-04T14-30-22_stripe-com step=scrape status=started
[14:30:25] job=2026-06-04T14-30-22_stripe-com step=scrape status=done duration=3.2s html_size=412KB
```

On error, full `cause` is logged and persisted to `meta.json`.

---

## 9. Build phases

Each phase is a single commit milestone with a validation step.

### Phase 0 — Scaffold
- `pnpm create next-app` (App Router, TS, Tailwind v4)
- `pnpm dlx shadcn@latest init` (neutral palette)
- Install: `@ai-sdk/anthropic ai @firecrawl/sdk cheerio zod`, dev: `tsx @types/cheerio`
- Create project directories listed in section 3.2
- `.env.example`, `.gitignore` (excludes `.env.local` and `data/jobs/*`)
- **Validate:** `pnpm dev` serves localhost:3000
- **Commit:** `chore: scaffold next.js + tailwind + shadcn`

### Phase 1 — Foundations
- `lib/env.ts` (Zod-validated env)
- `lib/errors.ts`
- `lib/storage/job-store.ts`
- `scripts/test-job-store.ts`
- **Validate:** `pnpm tsx scripts/test-job-store.ts` creates a fake job directory
- **Commit:** `feat: add env validation, error types, and job storage`

### Phase 2 — Scrape
- `lib/pipeline/scrape.ts` with URL validation, bot protection + login wall + lazy load detection
- `scripts/scrape.ts <url>`
- **Validate:** Test 4 URLs covering success, BOT_PROTECTION, LOGIN_WALL, lazy load retry
- **Commit:** `feat: add firecrawl scraping with error detection`

### Phase 3 — Parser
- `lib/pipeline/parse.ts` with strip + 5 metric extractors
- `scripts/parse.ts <job_id>`
- **Validate:** Run against jobs from Phase 2; inspect `metrics.json`
- **Commit:** `feat: add cheerio html parser with technical metrics`

### Phase 4 — Prompt 1
- `lib/schemas/report.ts` — `Calibration` + helpers (`ScoredItem`, `Finding`)
- `lib/prompts/identity.ts`
- `lib/pipeline/analyze.ts` — `runIdentity` only
- `scripts/identity.ts <job_id>`
- **Validate:** 3-5 sites; verify site_type accuracy, expected_sections ordering, confidence > 0.7 on clear pages
- **Commit:** `feat: add identity calibration prompt`

### Phase 5 — Prompts 2 & 3
- `lib/schemas/report.ts` — `ContentAnalysis`, `UIUXAnalysis`, `MergedSection`, `Report`
- `lib/prompts/content.ts`, `lib/prompts/uiux.ts`
- `lib/pipeline/analyze.ts` — `runContent`, `runUIUX`, `mergeSections`, `buildReport`
- `scripts/analyze.ts <job_id>`
- **Validate:** Section name alignment between prompts; animation-awareness instruction holds (test on a carousel-heavy page); scores within 1-10
- **Commit:** `feat: add content and ui/ux analysis prompts with section merge`

### Phase 6 — Orchestrator + API route
- `lib/pipeline/orchestrator.ts` (async generator)
- `app/api/analyze/route.ts` (POST → SSE)
- `lib/sse.ts` (shared encode + parse helpers)
- **Validate:** `curl -N -X POST` streams SSE events end-to-end
- **Commit:** `feat: wire orchestrator and sse analyze endpoint`

### Phase 7 — UI: input + progress
- `app/page.tsx` with `useReducer`
- `components/url-input.tsx`, `pipeline-progress.tsx`, `screenshot-preview.tsx`
- `lib/client/analyze-client.ts` (re-uses `lib/sse.ts` for parsing)
- **Validate:** Browser submit; step rows tick through; screenshot appears after scrape
- **Commit:** `feat: add url input and pipeline progress ui`

### Phase 8 — UI: report view
- All `components/report/*` + `score-badge.tsx`, `findings.tsx`
- **Validate:** 3 sites in browser; full report renders cleanly
- **Commit:** `feat: add full report view with section breakdown`

### Phase 9 — Error UI
- `components/error-state.tsx`
- `lib/client/error-titles.ts`
- Reducer handles `error` action
- **Validate:** Trigger 4 error scenarios manually
- **Commit:** `feat: add error states with retry flows`

### Phase 10 — Polish
- Loading transitions
- Placeholder URLs in input
- Screenshot slide-in animation
- Structured `console.log` per step
- QA pass on 5 sites
- Minimal `README.md` (setup + dev + manual test guide)
- **Commit:** `chore: polish ux and edge cases`

---

## 10. Open questions / future considerations

- **Cost monitoring**: every analysis runs 3 Opus 4.7 calls; rough estimate $0.25–$0.75 per analysis. No hard ceiling implemented; first iteration relies on developer self-discipline. Add a token/cost log to `meta.json` for visibility.
- **Section name canonicalization**: future improvement is fuzzy matching during merge (e.g. "Hero" ≈ "Header" ≈ "Above the fold") to reduce orphan `uiux: null` sections.
- **Prompt versioning**: when prompts iterate, add a `prompt_version` field to `request.json` so old jobs can be compared against new prompts.
- **Replay helper**: a `scripts/replay.ts <job_id> <step>` could re-run a single step against existing artifacts — useful for prompt tuning. Marked as nice-to-have, not in MVP.
- **Production storage migration**: when deploying, switch `JOB_STORAGE=fs` to `blob` (Vercel Blob) and gate logging behind structured logger (Pino → Vercel Logs).
