# Hawke

Landing page quality analysis. Paste a URL, get a UI/UX + content quality report.

Hawke scrapes a landing page with Firecrawl, extracts technical metrics with Cheerio,
then runs a 3-prompt Claude pipeline (calibration → content + UI/UX in parallel) and
streams a live report to the browser over Server-Sent Events.

## Setup

```bash
cp .env.example .env.local
# Fill in ANTHROPIC_API_KEY and FIRECRAWL_API_KEY
pnpm install
pnpm dev
# open http://localhost:3000
```

## Manual pipeline validation

Each step is independently runnable. The standalone scripts don't go through Next.js,
so load the env file explicitly:

```bash
node --env-file=.env.local --import tsx scripts/scrape.ts <url>       # writes data/jobs/<id>/01-scrape/
node --env-file=.env.local --import tsx scripts/parse.ts <job_id>     # writes 02-parse/metrics.json
node --env-file=.env.local --import tsx scripts/identity.ts <job_id>  # writes 03-prompts/1-identity/
node --env-file=.env.local --import tsx scripts/analyze.ts <job_id>   # runs full pipeline + writes report.json
```

Every analysis persists its artifacts under `data/jobs/<job_id>/` for debugging.

## Tests

```bash
pnpm test            # vitest (unit tests for pure logic)
pnpm exec tsc --noEmit
pnpm lint
```

## Project structure

See `docs/superpowers/specs/2026-06-04-hawke-core-pipeline-design.md` for the
detailed design. The implementation plan lives at
`docs/superpowers/plans/2026-06-04-hawke-core-pipeline.md`.

- `lib/pipeline/` — scrape, parse, metrics extractors, Claude calls, orchestrator
- `lib/schemas/` — Zod schemas for metrics and the final report
- `lib/prompts/` — system prompts for the three Claude passes
- `lib/storage/` — filesystem job store
- `app/api/analyze/` — POST SSE endpoint
- `components/report/` — report view UI
