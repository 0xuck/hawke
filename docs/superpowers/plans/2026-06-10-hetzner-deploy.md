# Hetzner Deploy + Domain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate Hawke from Vercel to a self-hosted Hetzner VPS reachable at `https://hawke-app.xyz`, with report storage moved from Vercel Blob to the local filesystem.

**Architecture:** Two Docker containers orchestrated by Compose — `app` (Next.js on the official Playwright image) + `caddy` (reverse proxy + automatic Let's Encrypt). Cloudflare DNS-only (gray cloud) points the apex `hawke-app.xyz` at the VPS. Reports live on disk under `/var/hawke/data/reports/<host>/<stamp>/report.json`. Vercel Blob is removed end-to-end; a one-shot script migrates existing Blob reports onto the filesystem during cutover.

**Tech Stack:** Next.js 16 (App Router), Playwright, TypeScript, Vitest, Docker Compose, Caddy v2, Cloudflare DNS.

**Spec:** `docs/superpowers/specs/2026-06-10-hetzner-deploy-design.md`

---

## File structure

**Modify:**
- `lib/storage/report-store.ts` — switch backend from Vercel Blob to filesystem
- `lib/admin/reports.ts` — drop the Blob branch; filesystem-only listing
- `app/admin/page.tsx` — drop the now-meaningless `source` badge
- `package.json` — remove `@vercel/blob`; promote `tsx` to a runtime dependency
- `.env.example` — production-shaped template
- `next.config.ts` — add `output: 'standalone'` for a small Docker runner

**Create:**
- `lib/storage/report-store.test.ts` — roundtrip + edge-case tests for filesystem storage
- `scripts/migrate-blob-to-fs.ts` — one-shot Blob → filesystem migration
- `scripts/blob-key-parse.ts` — pure helper (so the parser is unit-testable)
- `scripts/blob-key-parse.test.ts` — unit test for the parser
- `Dockerfile` — multi-stage build on the Playwright base image
- `docker-compose.yml` — `app` + `caddy` services with named host bind mounts
- `Caddyfile` — apex-only reverse proxy with automatic HTTPS
- `.dockerignore` — keep `data/`, `node_modules/`, `.next/`, `.env*` out of the build context

**Untouched but referenced (do not edit):**
- `lib/storage/report-key.ts` — `reportHost()`, `reportStamp()`, `reportPermalink()` are reused as-is
- `lib/storage/job-store.ts` — artifact layout stays put
- `lib/pipeline/orchestrator.ts` — calls `saveReport(report)` and that signature stays compatible
- `app/report/[host]/[ts]/page.tsx` — `loadReport(host, stamp)` signature stays compatible
- `lib/admin/session.ts`, `lib/admin/stats.ts` — admin panel untouched

---

## Task 1: Tests for the filesystem report-store

**Files:**
- Create: `lib/storage/report-store.test.ts`

Test-first. We don't have a real report fixture, so we build a minimal one that satisfies the `Report` zod schema by constructing it from the existing `buildReportFromSlices` defaults — but that's a lot of plumbing. Simpler: use a tiny hand-rolled fixture that matches `ReportT` shape and accept that future schema changes break this test (a good thing — it fails loud).

- [ ] **Step 1.1: Write the failing tests**

Create `lib/storage/report-store.test.ts`:

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportT } from '@/lib/schemas/report';

// We import lazily inside each test so the cwd override below is in effect when
// the module reads its DATA_ROOT constant.
async function load() {
  return await import('./report-store');
}

const FIXTURE: ReportT = {
  jobId: 'fixture',
  url: 'https://example.com/',
  screenshotUrl: '/api/job-image?job=fixture',
  screenshotWidth: 1280,
  screenshotHeight: 720,
  metadata: { title: 'Example', description: null },
  calibration: {
    site_type: 'product',
    audience: 'developers',
    primary_goal: 'sign-up',
    page_intent: 'home',
    notes: '',
  },
  technical_metrics: {
    images: { total: 0, withAlt: 0, decorative: 0, missingAlt: 0 },
    headings: { h1: 1, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0 },
    links: { total: 0, internal: 0, external: 0 },
    forms: { total: 0 },
    buttons: { total: 0 },
    meta: { hasTitle: true, hasDescription: false, hasViewport: true, hasOgImage: false, hasFavicon: false },
  },
  overall: { general_score: 50, content_score: 50, uiux_score: 50, summary: '', top_findings: [] },
  dimensions: {},
  sections: [],
  ai_visibility: null,
  incompleteCapture: false,
  disclaimer: 'test',
};

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'hawke-report-store-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules(); // force the module to re-read process.cwd()
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('saveReport / loadReport (filesystem)', () => {
  it('writes a report under data/reports/<host>/<stamp>/report.json and reads it back', async () => {
    const { saveReport, loadReport } = await load();
    const saved = await saveReport(FIXTURE);
    expect(saved).not.toBeNull();
    expect(saved!.permalink).toMatch(/^\/report\/example\.com\/\d{8}-\d{6}$/);
    const stamp = saved!.permalink.split('/').at(-1)!;
    const onDisk = path.join(tmp, 'data', 'reports', 'example.com', stamp, 'report.json');
    expect((await fs.stat(onDisk)).isFile()).toBe(true);

    const loaded = await loadReport('example.com', stamp);
    expect(loaded?.url).toBe(FIXTURE.url);
    expect(loaded?.overall.general_score).toBe(50);
  });

  it('returns null when the report file is missing', async () => {
    const { loadReport } = await load();
    expect(await loadReport('nope.example', '20260101-000000')).toBeNull();
  });

  it('returns null when the JSON on disk does not match the Report schema', async () => {
    const { loadReport } = await load();
    const dir = path.join(tmp, 'data', 'reports', 'bad.example', '20260101-000000');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'report.json'), '{"not":"a report"}');
    expect(await loadReport('bad.example', '20260101-000000')).toBeNull();
  });

  it('writes atomically — no partial file is visible', async () => {
    const { saveReport } = await load();
    const saved = await saveReport(FIXTURE);
    const stamp = saved!.permalink.split('/').at(-1)!;
    const dir = path.join(tmp, 'data', 'reports', 'example.com', stamp);
    const entries = await fs.readdir(dir);
    // Only report.json — no leftover *.tmp from the write-then-rename path.
    expect(entries.sort()).toEqual(['report.json']);
  });
});
```

- [ ] **Step 1.2: Run the tests — expect failures**

```bash
pnpm test -- lib/storage/report-store.test.ts
```

Expected: 4 failures. The current `saveReport` writes to Vercel Blob and returns `null` when no token is configured, so the roundtrip test fails on `expect(saved).not.toBeNull()`.

- [ ] **Step 1.3: Commit**

```bash
git add lib/storage/report-store.test.ts
git commit -m "test(report-store): roundtrip + edge cases for filesystem backend (red)"
```

---

## Task 2: Filesystem report-store implementation

**Files:**
- Modify: `lib/storage/report-store.ts`

- [ ] **Step 2.1: Replace the Blob implementation with filesystem**

Overwrite `lib/storage/report-store.ts` with:

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Report, type ReportT } from '@/lib/schemas/report';
import { reportHost, reportStamp, reportPermalink } from './report-key';

const DATA_ROOT = () => path.join(process.cwd(), 'data', 'reports');

export interface SavedReport {
  /** In-app permalink that renders this report, e.g. /report/stripe.com/20260609-194210 */
  permalink: string;
  /** Relative path under data/, e.g. reports/stripe.com/20260609-194210/report.json */
  key: string;
}

function reportPath(host: string, stamp: string): string {
  return path.join(DATA_ROOT(), host, stamp, 'report.json');
}

/**
 * Persists the final report JSON to data/reports/<host>/<stamp>/report.json.
 * Uses a write-then-rename pattern so a crash mid-write leaves either the old
 * file or the new file — never a half-written one.
 */
export async function saveReport(report: ReportT): Promise<SavedReport> {
  const host = reportHost(report.url);
  const stamp = reportStamp();
  const dest = reportPath(host, stamp);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(report));
  await fs.rename(tmp, dest);
  const key = path.posix.join('reports', host, stamp, 'report.json');
  return { permalink: reportPermalink(host, stamp), key };
}

/**
 * Loads a stored report by host + stamp. Returns null when the file is missing
 * or its contents don't match the current Report schema (so callers can 404).
 */
export async function loadReport(host: string, stamp: string): Promise<ReportT | null> {
  try {
    const raw = await fs.readFile(reportPath(host, stamp), 'utf-8');
    const parsed = Report.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
```

Notes:
- `blobConfigured()` is removed; the orchestrator's `saveReport(report).catch(...)` site treats it like any other Promise<SavedReport>.
- `DATA_ROOT` is a function so `process.cwd()` is read at call time (matters for the test that mocks `cwd`).
- The `key` field's value changes (no more `hawke/` namespace prefix) — only used by callers for logging today, so this is safe.

- [ ] **Step 2.2: Run the tests — expect green**

```bash
pnpm test -- lib/storage/report-store.test.ts
```

Expected: all 4 tests pass.

- [ ] **Step 2.3: Run the full test suite**

```bash
pnpm test
```

Expected: all tests pass (139+ now). No regressions in env, job-store, pipeline.

- [ ] **Step 2.4: Commit**

```bash
git add lib/storage/report-store.ts
git commit -m "feat(report-store): swap Vercel Blob for filesystem (green)"
```

---

## Task 3: Filesystem-only admin reports listing

**Files:**
- Modify: `lib/admin/reports.ts`

The current implementation reads jobs from `data/jobs/` AND queries Vercel Blob, then dedupes. After this task it reads jobs from `data/jobs/` AND the new `data/reports/` tree (so reports persisted in the new format show up even when no matching `data/jobs/` entry exists), then dedupes.

- [ ] **Step 3.1: Rewrite `lib/admin/reports.ts`**

Overwrite the file with:

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';

const DATA_DIR = () => path.join(process.cwd(), 'data');
const JOBS_ROOT = () => path.join(DATA_DIR(), 'jobs');
const REPORTS_ROOT = () => path.join(DATA_DIR(), 'reports');

export interface ReportListItem {
  host: string;
  stamp: string;
  url: string;
  finishedAt: string;
}

interface JobMeta {
  url?: string;
  status?: string;
  finishedAt?: string;
}

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
}

/** Convert a job's finishedAt ISO timestamp into the canonical YYYYMMDD-HHMMSS stamp. */
function stampFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`
  );
}

async function readFromJobs(): Promise<ReportListItem[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(JOBS_ROOT());
  } catch {
    return [];
  }
  const out: ReportListItem[] = [];
  await Promise.all(entries.map(async (jobId) => {
    try {
      const meta = JSON.parse(
        await fs.readFile(path.join(JOBS_ROOT(), jobId, 'meta.json'), 'utf-8'),
      ) as JobMeta;
      if (meta.status !== 'success' || !meta.url || !meta.finishedAt) return;
      const stamp = stampFromIso(meta.finishedAt);
      if (!stamp) return;
      out.push({ host: hostFromUrl(meta.url), stamp, url: meta.url, finishedAt: meta.finishedAt });
    } catch {
      // Skip jobs without a readable meta.
    }
  }));
  return out;
}

async function readFromReports(): Promise<ReportListItem[]> {
  let hosts: string[];
  try {
    hosts = await fs.readdir(REPORTS_ROOT());
  } catch {
    return [];
  }
  const out: ReportListItem[] = [];
  await Promise.all(hosts.map(async (host) => {
    const hostDir = path.join(REPORTS_ROOT(), host);
    let stamps: string[];
    try {
      stamps = await fs.readdir(hostDir);
    } catch {
      return;
    }
    await Promise.all(stamps.map(async (stamp) => {
      const reportPath = path.join(hostDir, stamp, 'report.json');
      try {
        const raw = await fs.readFile(reportPath, 'utf-8');
        const json = JSON.parse(raw) as { url?: string };
        const url = typeof json.url === 'string' ? json.url : `https://${host}`;
        const finishedAt = stampToIso(stamp) ?? new Date(0).toISOString();
        out.push({ host, stamp, url, finishedAt });
      } catch {
        // Skip unreadable reports.
      }
    }));
  }));
  return out;
}

/** Reverse of stampFromIso — used so the reports tree can sort against job timestamps. */
function stampToIso(stamp: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(stamp);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  return `${y}-${mo}-${d}T${h}:${mi}:${s}.000Z`;
}

/**
 * Aggregates successful reports from data/jobs/ and data/reports/, dedups by
 * `${host}/${stamp}` (jobs win — they carry the canonical original URL), and
 * returns newest first.
 */
export async function listReports(): Promise<ReportListItem[]> {
  const [jobs, reports] = await Promise.all([readFromJobs(), readFromReports()]);
  const seen = new Map<string, ReportListItem>();
  for (const item of jobs) seen.set(`${item.host}/${item.stamp}`, item);
  for (const item of reports) {
    const k = `${item.host}/${item.stamp}`;
    if (!seen.has(k)) seen.set(k, item);
  }
  return Array.from(seen.values()).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}
```

- [ ] **Step 3.2: Run the full test suite**

```bash
pnpm test
```

Expected: all tests pass. No tests existed for `reports.ts`; nothing should break elsewhere.

- [ ] **Step 3.3: Commit**

```bash
git add lib/admin/reports.ts
git commit -m "feat(admin): list reports from filesystem only (drop Blob branch)"
```

---

## Task 4: Admin dashboard — drop the source badge

**Files:**
- Modify: `app/admin/page.tsx`

The list item used to render a `fs` / `blob` badge using `r.source`. That field is gone now.

- [ ] **Step 4.1: Open `app/admin/page.tsx` and find the `<li>` block**

The current block (around the reports list):

```tsx
{pageItems.map((r) => (
  <li key={`${r.source}-${r.host}-${r.stamp}`}>
    <Link
      href={reportPermalink(r.host, r.stamp)}
      className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{r.host}</p>
        <p className="truncate text-xs text-muted-foreground">{r.url}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground">
        <time dateTime={r.finishedAt}>{new Date(r.finishedAt).toLocaleString()}</time>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide">{r.source}</span>
      </div>
    </Link>
  </li>
))}
```

- [ ] **Step 4.2: Replace it with the source-free version**

```tsx
{pageItems.map((r) => (
  <li key={`${r.host}-${r.stamp}`}>
    <Link
      href={reportPermalink(r.host, r.stamp)}
      className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{r.host}</p>
        <p className="truncate text-xs text-muted-foreground">{r.url}</p>
      </div>
      <time className="shrink-0 text-xs text-muted-foreground" dateTime={r.finishedAt}>
        {new Date(r.finishedAt).toLocaleString()}
      </time>
    </Link>
  </li>
))}
```

- [ ] **Step 4.3: Run build**

```bash
ADMIN_PASSWORD=test ADMIN_SESSION_SECRET=$(node -e "console.log('a'.repeat(48))") ANTHROPIC_API_KEY=sk-ant-test pnpm build
```

Expected: build succeeds. No TypeScript errors about the missing `source` field.

- [ ] **Step 4.4: Commit**

```bash
git add app/admin/page.tsx
git commit -m "refactor(admin): drop now-meaningless fs/blob source badge"
```

---

## Task 5: Remove the `@vercel/blob` dependency

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`

- [ ] **Step 5.1: Confirm there are no remaining imports**

```bash
grep -rn "@vercel/blob" --include="*.ts" --include="*.tsx" .
```

Expected: no matches. (If any appear, they're a bug from the earlier tasks — go back and remove them before this step.)

- [ ] **Step 5.2: Remove the dependency**

```bash
pnpm remove @vercel/blob
```

- [ ] **Step 5.3: Verify the tree is clean**

```bash
pnpm ls @vercel/blob
```

Expected: nothing returned (or "not found"). `package.json` should no longer list `@vercel/blob`.

- [ ] **Step 5.4: Run tests + build**

```bash
pnpm test && \
  ADMIN_PASSWORD=test ADMIN_SESSION_SECRET=$(node -e "console.log('a'.repeat(48))") ANTHROPIC_API_KEY=sk-ant-test pnpm build
```

Expected: both pass.

- [ ] **Step 5.5: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore(deps): remove @vercel/blob"
```

---

## Task 6: Tests for the migration script's parser

**Files:**
- Create: `scripts/blob-key-parse.ts`
- Create: `scripts/blob-key-parse.test.ts`

The script touches a network and the filesystem, but the part that's easy to break — parsing `hawke/<host>/<stamp>/report.json` into `{host, stamp}` — is pure. Test that.

- [ ] **Step 6.1: Write the failing test**

Create `scripts/blob-key-parse.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseBlobKey } from './blob-key-parse';

describe('parseBlobKey', () => {
  it('extracts host + stamp from a canonical key', () => {
    expect(parseBlobKey('hawke/stripe.com/20260609-194210/report.json'))
      .toEqual({ host: 'stripe.com', stamp: '20260609-194210' });
  });

  it('returns null for non-hawke prefixes', () => {
    expect(parseBlobKey('other/stripe.com/20260609-194210/report.json')).toBeNull();
  });

  it('returns null when the stamp does not match YYYYMMDD-HHMMSS', () => {
    expect(parseBlobKey('hawke/stripe.com/2026-06-09/report.json')).toBeNull();
  });

  it('returns null when the final segment is not report.json', () => {
    expect(parseBlobKey('hawke/stripe.com/20260609-194210/screenshot.png')).toBeNull();
  });

  it('returns null when the key has the wrong number of segments', () => {
    expect(parseBlobKey('hawke/stripe.com/report.json')).toBeNull();
    expect(parseBlobKey('hawke/extra/stripe.com/20260609-194210/report.json')).toBeNull();
  });
});
```

- [ ] **Step 6.2: Run it — expect failure**

```bash
pnpm test -- scripts/blob-key-parse.test.ts
```

Expected: import failure ("Cannot find module ./blob-key-parse") — the module doesn't exist yet.

- [ ] **Step 6.3: Implement the parser**

Create `scripts/blob-key-parse.ts`:

```ts
const STAMP_RE = /^\d{8}-\d{6}$/;

export interface BlobKey {
  host: string;
  stamp: string;
}

/** Parse `hawke/<host>/<stamp>/report.json` → {host, stamp}. Returns null for anything else. */
export function parseBlobKey(pathname: string): BlobKey | null {
  const parts = pathname.split('/');
  if (parts.length !== 4) return null;
  const [ns, host, stamp, file] = parts;
  if (ns !== 'hawke') return null;
  if (!STAMP_RE.test(stamp)) return null;
  if (file !== 'report.json') return null;
  return { host, stamp };
}
```

- [ ] **Step 6.4: Re-run the test — expect green**

```bash
pnpm test -- scripts/blob-key-parse.test.ts
```

Expected: all 5 tests pass.

- [ ] **Step 6.5: Commit**

```bash
git add scripts/blob-key-parse.ts scripts/blob-key-parse.test.ts
git commit -m "test(scripts): parser for hawke Blob keys"
```

---

## Task 7: One-shot Blob → filesystem migration script

**Files:**
- Create: `scripts/migrate-blob-to-fs.ts`

This script is **not** part of the runtime app — it runs once on Hetzner during cutover. It's invoked via `docker compose run --rm app pnpm tsx scripts/migrate-blob-to-fs.ts`.

- [ ] **Step 7.1: Re-add `@vercel/blob` as a one-shot dev dependency**

We removed it in Task 5 but the migration script needs it. Install it as a devDependency so production images don't ship it:

```bash
pnpm add -D @vercel/blob
```

Note for execution: the runner image still needs `tsx` and `@vercel/blob` available when the migration runs. Task 12 (Dockerfile) handles this — see the runner stage there.

- [ ] **Step 7.2: Write the migration script**

Create `scripts/migrate-blob-to-fs.ts`:

```ts
/* eslint-disable no-console */
// One-shot Blob → filesystem migration. Run once on Hetzner during the Vercel
// cutover. Reads every hawke/<host>/<stamp>/report.json from Vercel Blob and
// writes it to data/reports/<host>/<stamp>/report.json. Idempotent: skips
// reports that are already on disk.
//
// Usage (from /opt/hawke on the VPS):
//   BLOB_READ_WRITE_TOKEN=<token> docker compose run --rm app pnpm tsx scripts/migrate-blob-to-fs.ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { list } from '@vercel/blob';
import { parseBlobKey } from './blob-key-parse';

const DATA_ROOT = path.join(process.cwd(), 'data', 'reports');

interface Counts {
  total: number;
  written: number;
  skipped: number;
  failed: number;
}

async function alreadyOnDisk(host: string, stamp: string): Promise<boolean> {
  try {
    await fs.stat(path.join(DATA_ROOT, host, stamp, 'report.json'));
    return true;
  } catch {
    return false;
  }
}

async function downloadAndWrite(url: string, host: string, stamp: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url} → ${res.status}`);
  const body = await res.text();
  // Sanity-check it parses as JSON before we commit it to disk.
  JSON.parse(body);
  const dest = path.join(DATA_ROOT, host, stamp, 'report.json');
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${process.pid}.tmp`;
  await fs.writeFile(tmp, body);
  await fs.rename(tmp, dest);
}

async function main(): Promise<void> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error('BLOB_READ_WRITE_TOKEN is not set — nothing to migrate.');
    process.exit(2);
  }
  const counts: Counts = { total: 0, written: 0, skipped: 0, failed: 0 };
  let cursor: string | undefined;

  do {
    const page = await list({ prefix: 'hawke/', cursor, limit: 1000 });
    for (const blob of page.blobs) {
      counts.total++;
      const parsed = parseBlobKey(blob.pathname);
      if (!parsed) {
        // Non-report.json entries (screenshots etc., if any) — skip silently.
        counts.skipped++;
        continue;
      }
      const { host, stamp } = parsed;
      if (await alreadyOnDisk(host, stamp)) {
        counts.skipped++;
        continue;
      }
      try {
        await downloadAndWrite(blob.url, host, stamp);
        counts.written++;
        console.log(`written  ${host}/${stamp}`);
      } catch (e) {
        counts.failed++;
        console.error(`FAILED   ${host}/${stamp}: ${(e as Error).message}`);
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  console.log(`\n${JSON.stringify(counts, null, 2)}`);
  if (counts.failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error('migration crashed:', e);
  process.exit(1);
});
```

- [ ] **Step 7.3: Smoke test locally with the real BLOB token**

Locally, with `BLOB_READ_WRITE_TOKEN` already in `.env.local`:

```bash
pnpm tsx scripts/migrate-blob-to-fs.ts
```

Expected: a stream of `written  <host>/<stamp>` lines, then a counts summary. Running it a second time should print no `written` lines and `skipped` should equal the total — proving idempotency.

Verify:
```bash
ls data/reports/ | head
```

Expected: a list of host directories (`stripe.com`, `akbank.com`, …) populated under `data/reports/`.

- [ ] **Step 7.4: Add tests still all green**

```bash
pnpm test
```

Expected: all tests pass (the migration script itself isn't in the test suite, but its parser is from Task 6).

- [ ] **Step 7.5: Commit**

```bash
git add scripts/migrate-blob-to-fs.ts package.json pnpm-lock.yaml
git commit -m "feat(scripts): one-shot Vercel Blob → filesystem migration"
```

---

## Task 8: Production-shaped `.env.example`

**Files:**
- Modify: `.env.example`

The current file references `FIRECRAWL_API_KEY` (gone) and has no admin variables. Make it match what runs in production.

- [ ] **Step 8.1: Overwrite `.env.example`**

```env
# Anthropic API key for the analysis pipeline (Prompts 1–4).
ANTHROPIC_API_KEY=sk-ant-...

# Admin panel — used by the /admin gate.
# ADMIN_SESSION_SECRET must be at least 32 characters; generate with:
#   node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
ADMIN_PASSWORD=
ADMIN_SESSION_SECRET=

# Set to "production" when running under `node server.js` (Docker runner).
NODE_ENV=production

# TEMPORARY — only set during the one-shot Vercel Blob → filesystem migration.
# Remove from .env after `scripts/migrate-blob-to-fs.ts` finishes.
# BLOB_READ_WRITE_TOKEN=
```

- [ ] **Step 8.2: Commit**

```bash
git add .env.example
git commit -m "docs(env): production-shaped .env.example"
```

---

## Task 9: Next.js standalone output

**Files:**
- Modify: `next.config.ts`

`output: 'standalone'` makes `pnpm build` emit `.next/standalone/server.js` — a self-contained Node entry point that pulls in only the modules the app actually uses. That's what the Docker runner stage copies.

- [ ] **Step 9.1: Add `output: 'standalone'`**

Edit `next.config.ts` — add the line after `serverExternalPackages`:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output for the self-hosted Docker runner — emits .next/standalone/server.js.
  output: 'standalone',
  // Browser + native deps are Node-only; keep them external (not webpack-bundled).
  serverExternalPackages: ['playwright', 'playwright-core', '@sparticuz/chromium', 'sharp'],
  // Next's tracer can miss @sparticuz/chromium's brotli-packed Chromium binary (it isn't
  // `require`d — it's extracted at runtime), so force it into the analyze function, which
  // launches it on Vercel.
  outputFileTracingIncludes: {
    // @sparticuz/chromium's binary and playwright-core's runtime data files (e.g.
    // browsers.json) aren't `require`d, so the tracer misses them — force the whole
    // packages into the analyze function, which launches the browser on Vercel.
    '/api/analyze': [
      'node_modules/@sparticuz/chromium/**',
      'node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/**',
    ],
  },
  // Routes that read local debug artifacts at runtime (e.g. /redesign/report, /api/job-image
  // use `process.cwd()/data/...`) make the tracer pull the ENTIRE 600MB+ `data/` tree into
  // those functions, blowing past the 300MB limit. The data store is now on disk, so never
  // trace local job artifacts into any function.
  outputFileTracingExcludes: {
    '/*': ['data/**'],
  },
};

export default nextConfig;
```

- [ ] **Step 9.2: Verify the build emits `standalone/`**

```bash
ADMIN_PASSWORD=test ADMIN_SESSION_SECRET=$(node -e "console.log('a'.repeat(48))") ANTHROPIC_API_KEY=sk-ant-test pnpm build
ls .next/standalone/
```

Expected: `.next/standalone/` exists and contains `server.js`, `package.json`, and a `node_modules/` subset.

- [ ] **Step 9.3: Commit**

```bash
git add next.config.ts
git commit -m "build: emit Next.js standalone output for the Docker runner"
```

---

## Task 10: Dockerfile

**Files:**
- Create: `Dockerfile`

Multi-stage. Base: official Playwright image (Chromium + system deps pre-installed → no `apt install` step needed). Runner stage stays small via standalone output.

- [ ] **Step 10.1: Create `Dockerfile`**

```dockerfile
# syntax=docker/dockerfile:1.7

# Playwright official image: Ubuntu Jammy + Node 20 + Chromium and all browser
# system dependencies pre-installed. Pin to the exact Playwright version we use
# in package.json so the bundled browsers match playwright-core.
ARG PLAYWRIGHT_VERSION=v1.60.0-jammy
FROM mcr.microsoft.com/playwright:${PLAYWRIGHT_VERSION} AS base
WORKDIR /app
RUN corepack enable

# --- deps -----------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# --- builder --------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build args required by Next.js's env validation at build time. These are
# placeholders — the real values come from .env at runtime.
ARG NEXT_TELEMETRY_DISABLED=1
ENV NEXT_TELEMETRY_DISABLED=$NEXT_TELEMETRY_DISABLED
RUN ANTHROPIC_API_KEY=build-placeholder \
    ADMIN_PASSWORD=build-placeholder \
    ADMIN_SESSION_SECRET=build-placeholder-build-placeholder-build \
    pnpm build

# --- runner ---------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Next standalone output: the self-contained server + its node_modules subset.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# The one-shot migration script + its runtime deps (tsx, @vercel/blob). These
# aren't in the standalone bundle because they're only used by `docker compose
# run`, never by the server. Keeping them here means we don't need a second
# image just for migration.
COPY --from=builder /app/scripts ./scripts
COPY --from=deps /app/node_modules/tsx ./node_modules/tsx
COPY --from=deps /app/node_modules/@vercel/blob ./node_modules/@vercel/blob
COPY --from=deps /app/node_modules/.pnpm ./node_modules/.pnpm
COPY --from=deps /app/package.json ./package.json

# Run as the non-root pwuser provided by the Playwright base image.
USER pwuser
EXPOSE 3000
CMD ["node", "server.js"]
```

Notes for the engineer:
- `corepack enable` makes `pnpm` available (Playwright image ships Node 20 which bundles corepack).
- The `pnpm build` step needs all four env vars or `lib/env.ts`'s zod schema throws. We pass build-time placeholders; real values come from `.env` at runtime.
- `node_modules/.pnpm` is copied because pnpm uses a content-addressed store and `tsx`'s real files live there.
- The `pwuser` user owns `/app` after the COPYs because Docker's COPY chowns to root by default; if the migration script needs to write outside the mounted volume, add `--chown=pwuser:pwuser` to the relevant COPY lines. (For v1 this isn't needed — writes go to `/app/data` which is the host bind mount.)

- [ ] **Step 10.2: Local build smoke test**

```bash
docker build -t hawke:local .
```

Expected: build succeeds. First build is slow (~5 min — pulling the Playwright base image is ~1GB).

- [ ] **Step 10.3: Commit**

```bash
git add Dockerfile
git commit -m "build(docker): multi-stage Dockerfile on Playwright base"
```

---

## Task 11: docker-compose, Caddyfile, .dockerignore

**Files:**
- Create: `docker-compose.yml`, `Caddyfile`, `.dockerignore`

- [ ] **Step 11.1: Create `docker-compose.yml`**

```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - /var/hawke/caddy/data:/data
      - /var/hawke/caddy/config:/config
    depends_on:
      - app

  app:
    build: .
    restart: unless-stopped
    env_file: .env
    volumes:
      - /var/hawke/data:/app/data
    expose:
      - "3000"
```

- [ ] **Step 11.2: Create `Caddyfile`**

```caddyfile
hawke-app.xyz {
    reverse_proxy app:3000
}
```

- [ ] **Step 11.3: Create `.dockerignore`**

```gitignore
# VCS
.git
.gitignore

# Node
node_modules
npm-debug.log*
.pnpm-store

# Next.js
.next
out

# Local runtime data — host bind mount provides this in production
data

# Env files — provided at runtime via env_file
.env
.env.*

# Editor / OS
.vscode
.idea
.DS_Store

# Docs that don't need to be in the image
docs

# Test outputs
coverage
*.log
```

- [ ] **Step 11.4: Verify locally — full stack up**

```bash
# Build and start
docker compose build
docker compose up -d
docker compose ps
```

Expected: `app` and `caddy` both `running (healthy)` or `running`. Caddy will try to fetch a Let's Encrypt cert for `hawke-app.xyz` on a local box where DNS doesn't point to this machine — that **will fail** in the logs (`acme: error`). That's expected for the local smoke test; we just confirm the containers come up and the app responds internally:

```bash
docker compose exec app wget -qO- http://localhost:3000 | head -c 200
```

Expected: HTML containing the Hawke landing page.

Then tear down:

```bash
docker compose down
```

- [ ] **Step 11.5: Commit**

```bash
git add docker-compose.yml Caddyfile .dockerignore
git commit -m "build(docker): compose + Caddy reverse proxy + dockerignore"
```

---

## Task 12: Push the branch

**Files:** none

- [ ] **Step 12.1: Push to GitHub**

```bash
git push -u origin HEAD
```

Expected: branch pushed. (The engineer will SSH into Hetzner and `git pull` it down in the runbook below.)

---

# Hetzner Operations Runbook

This is the operational sequence the user runs on the VPS. It's not a code task — no tests, no commits — but it's required to complete the deploy. Tick the boxes as you go.

## H1: Hetzner VPS prep

- [ ] **H1.1: SSH in as root (or sudo user)**
  ```bash
  ssh root@<HETZNER_IP>
  ```

- [ ] **H1.2: Remove the previous tenant**
  Identify and stop any running app (`systemctl list-units --type=service --state=running`, `docker ps`, `lsof -i :80`), then remove its files. *Be careful* — confirm you're on the right box and there's nothing you want to keep.

- [ ] **H1.3: Reclaim disk**
  ```bash
  docker system prune -af --volumes  # only if docker existed before
  ```

- [ ] **H1.4: Install Docker + Compose plugin (if missing)**
  ```bash
  curl -fsSL https://get.docker.com | sh
  apt-get install -y docker-compose-plugin
  docker --version
  docker compose version
  ```

- [ ] **H1.5: Open the firewall**
  ```bash
  ufw allow 22/tcp
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw allow 443/udp
  ufw --force enable
  ufw status
  ```
  If using Hetzner Cloud Firewall instead, mirror the same rules in the console.

- [ ] **H1.6: Create the persistent data directories**
  ```bash
  mkdir -p /var/hawke/data /var/hawke/caddy/data /var/hawke/caddy/config
  ```

- [ ] **H1.7: Clone the repo**
  ```bash
  git clone https://github.com/<user>/hawke /opt/hawke
  cd /opt/hawke
  git checkout <branch-name>   # the branch from Task 12
  ```

- [ ] **H1.8: Create `.env` (production)**
  Copy `.env.example` to `.env`, fill in real values:
  ```bash
  cp .env.example .env
  # Generate a strong session secret:
  node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
  # Edit .env: paste the secret as ADMIN_SESSION_SECRET, set ADMIN_PASSWORD,
  # paste ANTHROPIC_API_KEY, set NODE_ENV=production, and TEMPORARILY uncomment
  # + paste BLOB_READ_WRITE_TOKEN (we'll remove it after the migration).
  nano .env
  ```

## H2: DNS

- [ ] **H2.1: Cloudflare zone setup**
  In Cloudflare dashboard: add `hawke-app.xyz` as a zone. Copy the assigned nameservers and set them at the domain registrar. Wait for the zone to show "Active" (can take minutes to hours).

- [ ] **H2.2: A record (DNS-only)**
  In Cloudflare → DNS → Records:
  - Type: `A`
  - Name: `@` (apex)
  - IPv4: `<HETZNER_IP>`
  - Proxy status: **DNS only (gray cloud)**
  - TTL: Auto

- [ ] **H2.3: Verify propagation**
  ```bash
  dig hawke-app.xyz +short
  ```
  Expected: returns the Hetzner IP. **Do not proceed until this is true** — starting Caddy before DNS resolves will burn Let's Encrypt rate limit (5 failures per week per host).

## H3: Migrate Blob reports → filesystem

- [ ] **H3.1: Build the app image**
  ```bash
  cd /opt/hawke
  docker compose build app
  ```
  First build is slow (~5 min).

- [ ] **H3.2: Run the migration**
  ```bash
  docker compose run --rm app pnpm tsx scripts/migrate-blob-to-fs.ts
  ```
  Expected output: a stream of `written  <host>/<stamp>` lines, then a JSON summary like `{"total": 68, "written": 68, "skipped": 0, "failed": 0}`.

- [ ] **H3.3: Verify on disk**
  ```bash
  ls /var/hawke/data/reports/ | head
  find /var/hawke/data/reports/ -name report.json | wc -l
  ```
  Expected: host directories present, count matches `written` + previously-written entries.

- [ ] **H3.4: Remove the Blob token from `.env`**
  Edit `/opt/hawke/.env`, delete the `BLOB_READ_WRITE_TOKEN=...` line. The app no longer needs it.

## H4: First boot

- [ ] **H4.1: Start the stack**
  ```bash
  docker compose up -d
  ```

- [ ] **H4.2: Watch Caddy obtain the cert**
  ```bash
  docker compose logs -f caddy
  ```
  Expected: within ~30s, lines like `certificate obtained successfully` and `serving initial configuration`. Ctrl-C when you see them.

- [ ] **H4.3: TLS health check**
  ```bash
  curl -I https://hawke-app.xyz
  openssl s_client -connect hawke-app.xyz:443 -servername hawke-app.xyz </dev/null 2>/dev/null \
    | openssl x509 -noout -issuer -subject -dates
  ```
  Expected: `HTTP/2 200`; issuer mentions "Let's Encrypt"; valid `notBefore` / `notAfter` ~90 days apart.

- [ ] **H4.4: Browser smoke test**
  Open `https://hawke-app.xyz`:
  - Landing page renders.
  - Run an analysis on a small site (e.g. `https://example.com`) — pipeline completes, report renders.
  - Visit `/report/example.com/<stamp>` directly — the just-created report loads.
  - Visit `/admin` — redirects to `/admin/login`. Sign in with `ADMIN_PASSWORD`. Stats and migrated reports appear with pagination.

## H5: Done

- [ ] **H5.1: Sanity grep for Vercel leftovers**
  ```bash
  grep -rn "vercel" --include="*.ts" --include="*.tsx" /opt/hawke || echo "clean"
  ```
  Expected: `clean`, OR only matches in `scripts/migrate-blob-to-fs.ts` (the one-shot Blob → filesystem migration imports `@vercel/blob`; remove it later if you want to slim the runner image).

- [ ] **H5.2: Note the future-update workflow**
  Subsequent deploys are:
  ```bash
  cd /opt/hawke && git pull && docker compose up -d --build
  ```
  Volume data at `/var/hawke/data` is preserved across rebuilds.

---

## Rollback playbook

| Scenario | Action |
| --- | --- |
| Cert issuance fails | `docker compose logs caddy`. If DNS, fix and `docker compose restart caddy`. If Let's Encrypt rate-limited, temporarily enable Cloudflare proxy + Flexible SSL as a stopgap (insecure between CF and origin — fix the root cause within hours, not days). |
| Bad release after `git pull` | `git checkout <previous-sha> && docker compose up -d --build`. `/var/hawke/data` is unaffected. |
| App container OOMs | `docker compose logs app` for the OOM line. Add a swap file or upsize the VPS — Playwright + Chromium peak ~1.5 GB per analysis. |
| Disk fills | `du -sh /var/hawke/data/jobs/*` — artifacts under `01-scrape/`, `03-prompts/` are cleaned up after each success but failures leave them behind. `rm -rf` the offending job IDs. |
| Disaster recovery | Manual `rsync /var/hawke/data/ <backup-host>:/...`. Automated backups are out of scope for v1. |

---

## Cleanup after a successful deploy

- [ ] **C1: Move the spec + plan to "shipped"**
  Optional housekeeping — leave the files in `docs/superpowers/{specs,plans}/`; they document history.

- [ ] **C2: Update the memory file**
  After the deploy is verified, update `project_hetzner_migration.md` to reflect "shipped" status. (The user does this — claude maintains memory.)

- [ ] **C3: Cancel the Vercel project + delete the Blob store**
  In the Vercel dashboard: delete the `hawke` project and the Blob store. This is irreversible — only do it after the new deploy has been stable for ≥1 day and you've verified migrated reports load.
