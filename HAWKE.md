# Hawke — Core Pipeline Brief

## What we're building

Hawke analyzes a single landing page and returns a structured quality report scoring it on **UI/UX** and **content** quality. A user pastes a URL, Hawke scrapes the page, runs it through an AI analysis pipeline, and renders a report.

This brief covers the **core pipeline only** — no auth, no payment, no tier system yet. The goal is a working end-to-end flow: `URL in → report out`.

## Scope (this phase)

In scope:
- URL input
- Scraping (screenshot + HTML + metadata)
- HTML parsing for technical metrics
- AI analysis pipeline (3 chained prompts)
- Report rendering (general score + section breakdown)
- Basic error handling for failed scrapes

Out of scope (later phases):
- Auth / magic link login
- Tier system (basic / advanced / expert)
- Payment
- Saved report history
- Multi-page crawl
- Site-type pattern library

## Stack

- **Next.js** (App Router) — frontend + API routes
- **Firecrawl** — scraping (cloud free tier to start)
- **Claude API** (Anthropic) — analysis
- **Cheerio** — HTML parsing for technical metrics
- **Tailwind** — styling

No database in this phase. The report lives in memory / client state for now.

## Pipeline flow

```
URL input
  → Firecrawl scrape (screenshot + html + metadata)
  → HTML parser (Cheerio) extracts technical metrics → JSON
  → Claude analysis (3 chained prompts)
  → Report render
```

### Step 1 — Scrape (Firecrawl)

Use the Firecrawl `POST /v2/scrape` endpoint. Request `markdown`, `html`, and `screenshot` formats in a single call.

For lazy-loaded content: if the scrape returns suspiciously little content, use the Interact endpoint (`POST /v2/scrape/{id}/interact`) to scroll down, then re-scrape. Always close the session with `DELETE /v2/scrape/{id}/interact`.

Capture from the response:
- `screenshot` — for visual analysis
- `html` — raw, to be parsed
- `metadata` (title, description, ogDescription) — how the site describes itself

### Step 2 — HTML parser (Cheerio, our code, not Claude)

Strip the HTML first: remove `script`, `style`, `noscript`, `svg` tags and tracking attributes. Keep semantic HTML (header, nav, main, footer).

Then extract technical metrics into JSON:
- Heading hierarchy — is there an H1? Are H2/H3 in logical order?
- Color contrast — text vs background contrast ratio (WCAG)
- Font consistency — how many distinct font-sizes / font-families are used?
- Color palette — how many distinct colors? Is the palette focused or scattered?
- Button style consistency — how many button variants exist?

This is deterministic, computed in code — never sent to Claude as raw HTML.

### Step 3 — Claude analysis (3 chained prompts)

**Prompt 1 — Site identity & calibration**
Input: metadata + stripped HTML + screenshot.
Output (JSON):
```json
{
  "site_type": "...",
  "target_audience": "...",
  "conversion_goal": "...",
  "expected_patterns": ["..."],
  "confidence_score": 0.0
}
```
Each site is analyzed on its own terms — patterns are generated fresh per site (no library yet). The output becomes context for the next two prompts.

**Prompt 2 — Flow & content analysis**
Input: Prompt 1 output (calibration) + stripped HTML + screenshot.
Evaluates: section ordering / funnel logic, message hierarchy, content presence vs. expectations. Does the page deliver what its type promises?

**Prompt 3 — UI/UX analysis**
Input: Prompt 1 output (calibration) + screenshot.
Evaluates item-by-item UI/UX (visual hierarchy, CTA clarity, whitespace, visual consistency, navigation), scored against the calibrated expectations.

Prompts 2 and 3 can run in parallel — they both depend only on Prompt 1, not on each other.

### Step 4 — Report render

Two-level structure:
1. **General** — overall score + UI/UX score + content score + top critical findings.
2. **Section breakdown** — one card per detected section (e.g. Hero, Stats, How it works, Clients, Testimonials), each with separate UI/UX and content scores plus + / − / → notes.

## Important behaviors

### Animation awareness
Analysis runs on a static screenshot. The model must NOT flag intentional interactive design (carousels with partially-clipped edge cards, hover states, scroll animations, parallax) as bugs. Add an explicit instruction in the prompts: assume edge-clipping, faded overlays, and positioned elements may be interactive; do not criticize them as defects. Include a short disclaimer in the report: "Analysis is based on a static capture. Animations, hover states, and interactive elements are out of scope."

### Error handling
| Scenario | Detection | User message |
|---|---|---|
| Bot protection | Firecrawl 403 / captcha | "This site is bot-protected and can't be analyzed." |
| Login wall | Content is mostly a login form | "This page requires login and can't be accessed." |
| Lazy load | Scrape returns empty / very little | Retry with Interact (scroll), then give up |
| Very slow | Timeout exceeded | "This site loads too slowly; analysis cancelled." |

Timeout thresholds are not fixed — calibrate during testing.

## Scoring conventions
- All scores on a 1–10 scale.
- Each scored item returns: `{ score, reasoning, recommendations[] }`.
- Findings are tagged by priority: critical / important / improvement.

## Build order
1. Scaffold Next.js + Tailwind, single page with a URL input.
2. Wire Firecrawl scrape — log the raw response, confirm screenshot + html + metadata come through.
3. Build the Cheerio parser — output the technical metrics JSON.
4. Write and test Prompt 1 in isolation — confirm clean JSON output.
5. Add Prompts 2 and 3 (parallel), passing Prompt 1's output as context.
6. Build the report UI — general summary + section cards.
7. Add the error-handling matrix.

Get steps 2–4 working manually before building UI around them — confirm the pipeline produces good output before investing in the interface.
