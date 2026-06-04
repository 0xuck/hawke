# Hawke Core Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an end-to-end web app that scrapes a landing page URL, runs it through a 3-prompt Claude analysis pipeline, and renders a UI/UX + content quality report streamed live to the user.

**Architecture:** Next.js App Router with a single `POST /api/analyze` route that streams Server-Sent Events. The orchestrator runs Firecrawl scrape → Cheerio HTML parse → Claude Prompt 1 (calibration) → Claude Prompts 2 & 3 in parallel (content + UI/UX), persisting every artifact to `data/jobs/<job_id>/` for debugging. The client uses fetch + ReadableStream to consume SSE events into a `useReducer` state machine that drives an idle/analyzing/complete/error UI.

**Tech Stack:** Next.js 16 (App Router), TypeScript, pnpm, Tailwind v4, shadcn/ui, Vercel AI SDK (`@ai-sdk/anthropic`), Claude Opus 4.7 (`claude-opus-4-7`), Firecrawl v2, Cheerio, Zod, Vitest for unit tests.

**Reference spec:** `docs/superpowers/specs/2026-06-04-hawke-core-pipeline-design.md`

**Testing philosophy:** Pure logic (URL validation, detection heuristics, HTML parsing, score merging, SSE encoding) gets unit tests via Vitest. I/O-heavy components (Firecrawl, Claude, UI) are validated manually via CLI scripts and browser per the spec's "validate pipeline before UI" philosophy.

---

## Phase 0 — Scaffold

### Task 0.1: Initialize Next.js project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, plus all defaults from `create-next-app`

- [ ] **Step 1: Run create-next-app inside the existing directory**

```bash
cd /Users/ukochan/Desktop/Cursor/hawke
pnpm create next-app@latest . --typescript --tailwind --app --no-src-dir --import-alias "@/*" --use-pnpm --eslint --no-turbopack
```

When prompted "directory not empty, continue?" answer **yes**. The existing `HAWKE.md`, `docs/`, `.gitignore`, and `.git` will be preserved.

- [ ] **Step 2: Verify dev server boots**

```bash
pnpm dev
```

Expected: server listens on `http://localhost:3000` and serves the default Next.js page without errors. Stop with `Ctrl-C`.

- [ ] **Step 3: Merge generated `.gitignore` with existing**

Open `.gitignore` and confirm these lines exist (add any missing):

```
# Env
.env.local
.env*.local

# Job artifacts (debug data, regenerated per analysis)
data/jobs/*
!data/jobs/.gitkeep

# Next.js / Node
node_modules
.next
out
build

# OS
.DS_Store
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: scaffold next.js + tailwind app"
```

---

### Task 0.2: Install pipeline dependencies

**Files:**
- Modify: `package.json` (via pnpm)

- [ ] **Step 1: Install runtime deps**

```bash
pnpm add ai @ai-sdk/anthropic @mendable/firecrawl-js cheerio zod culori
```

Notes:
- `@mendable/firecrawl-js` is the official Firecrawl SDK
- `culori` is used for LAB color clustering in the palette extractor
- `ai` + `@ai-sdk/anthropic` give us `generateObject` with Zod schemas

- [ ] **Step 2: Install dev deps**

```bash
pnpm add -D tsx @types/cheerio vitest @vitest/ui happy-dom
```

- [ ] **Step 3: Add scripts to `package.json`**

Replace the `scripts` field in `package.json` with:

```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:ui": "vitest --ui"
}
```

- [ ] **Step 4: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['**/*.test.ts', '**/*.test.tsx'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
});
```

- [ ] **Step 5: Verify Vitest runs**

```bash
pnpm test
```

Expected: "No test files found" — that's fine, exits 0.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml vitest.config.ts
git commit -m "chore: add pipeline dependencies and vitest config"
```

---

### Task 0.3: Project directory scaffold

**Files:**
- Create: empty placeholder structure with `.gitkeep` files where needed

- [ ] **Step 1: Create lib + components subdirectories**

```bash
mkdir -p lib/pipeline lib/prompts lib/schemas lib/storage lib/client
mkdir -p components/report components/ui
mkdir -p scripts
mkdir -p data/jobs
touch data/jobs/.gitkeep
```

- [ ] **Step 2: Create `.env.example`**

```bash
cat > .env.example <<'EOF'
ANTHROPIC_API_KEY=sk-ant-...
FIRECRAWL_API_KEY=fc-...
EOF
```

- [ ] **Step 3: Create `.env.local` with the provided keys**

```bash
cat > .env.local <<'EOF'
ANTHROPIC_API_KEY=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
FIRECRAWL_API_KEY=fc-00be5c35a13c47678b45975a44cc4ad6
EOF
```

Verify it is gitignored:

```bash
git check-ignore .env.local
# Expected output: .env.local
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: add project directory scaffold and env.example"
```

---

### Task 0.4: Initialize shadcn/ui

**Files:**
- Modify: `tailwind.config.ts`, `app/globals.css`, `components.json`

- [ ] **Step 1: Run shadcn init**

```bash
pnpm dlx shadcn@latest init -d
```

Use defaults: Neutral base color, CSS variables yes. This writes `components.json`, updates Tailwind config, sets up CSS variables in `globals.css`.

- [ ] **Step 2: Install the components we'll use**

```bash
pnpm dlx shadcn@latest add card badge tabs collapsible progress alert button input skeleton separator
```

- [ ] **Step 3: Verify install**

```bash
ls components/ui
# Expected: alert.tsx badge.tsx button.tsx card.tsx collapsible.tsx input.tsx progress.tsx separator.tsx skeleton.tsx tabs.tsx
```

- [ ] **Step 4: Verify dev server still boots cleanly**

```bash
pnpm dev
```

Expected: no compile errors. Stop with `Ctrl-C`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: initialize shadcn/ui and install base components"
```

---

## Phase 1 — Foundations (env, errors, job storage)

### Task 1.1: Validated env vars

**Files:**
- Create: `lib/env.ts`, `lib/env.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/env.test.ts`:

```ts
import { describe, expect, it, beforeEach } from 'vitest';

describe('env validation', () => {
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.FIRECRAWL_API_KEY;
  });

  it('throws when ANTHROPIC_API_KEY is missing', async () => {
    process.env.FIRECRAWL_API_KEY = 'fc-test';
    await expect(import('./env?missing-anthropic')).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });

  it('throws when FIRECRAWL_API_KEY is missing', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
    await expect(import('./env?missing-firecrawl')).rejects.toThrow(/FIRECRAWL_API_KEY/);
  });

  it('returns env when all keys present', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
    process.env.FIRECRAWL_API_KEY = 'fc-test';
    const { env } = await import('./env?present');
    expect(env.ANTHROPIC_API_KEY).toBe('sk-ant-test');
    expect(env.FIRECRAWL_API_KEY).toBe('fc-test');
  });
});
```

- [ ] **Step 2: Run test, confirm failure**

```bash
pnpm test lib/env.test.ts
```

Expected: FAIL — `lib/env.ts` doesn't exist yet.

- [ ] **Step 3: Implement `lib/env.ts`**

```ts
import { z } from 'zod';

const EnvSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1, 'ANTHROPIC_API_KEY is required'),
  FIRECRAWL_API_KEY: z.string().min(1, 'FIRECRAWL_API_KEY is required'),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => i.message).join(', ');
  throw new Error(`Invalid environment: ${issues}`);
}

export const env = parsed.data;
```

- [ ] **Step 4: Run tests, confirm pass**

```bash
pnpm test lib/env.test.ts
```

Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/env.ts lib/env.test.ts
git commit -m "feat: add zod-validated env vars"
```

---

### Task 1.2: Error types and user messages

**Files:**
- Create: `lib/errors.ts`

- [ ] **Step 1: Implement `lib/errors.ts`**

```ts
export const STEP_NAMES = ['scrape', 'parse', 'identity', 'content', 'uiux'] as const;
export type StepName = (typeof STEP_NAMES)[number];

export enum ErrorCode {
  INVALID_URL = 'INVALID_URL',
  UNREACHABLE_URL = 'UNREACHABLE_URL',
  BOT_PROTECTION = 'BOT_PROTECTION',
  LOGIN_WALL = 'LOGIN_WALL',
  CONTENT_TOO_SPARSE = 'CONTENT_TOO_SPARSE',
  SCRAPE_TIMEOUT = 'SCRAPE_TIMEOUT',
  FIRECRAWL_API_ERROR = 'FIRECRAWL_API_ERROR',
  CLAUDE_API_ERROR = 'CLAUDE_API_ERROR',
  CLAUDE_RATE_LIMIT = 'CLAUDE_RATE_LIMIT',
  CLAUDE_SCHEMA_INVALID = 'CLAUDE_SCHEMA_INVALID',
  PIPELINE_TIMEOUT = 'PIPELINE_TIMEOUT',
  UNKNOWN = 'UNKNOWN',
}

export const USER_MESSAGES: Record<ErrorCode, string> = {
  [ErrorCode.INVALID_URL]: "That doesn't look like a valid URL. Try something like https://example.com",
  [ErrorCode.UNREACHABLE_URL]: "We couldn't reach that URL. Check the spelling and try again.",
  [ErrorCode.BOT_PROTECTION]: "This site is bot-protected and can't be analyzed.",
  [ErrorCode.LOGIN_WALL]: "This page requires login and can't be accessed.",
  [ErrorCode.CONTENT_TOO_SPARSE]: "We couldn't load enough content from this page to analyze.",
  [ErrorCode.SCRAPE_TIMEOUT]: "This site loads too slowly; analysis cancelled.",
  [ErrorCode.FIRECRAWL_API_ERROR]: "Our scraping service is having trouble. Please try again in a moment.",
  [ErrorCode.CLAUDE_API_ERROR]: "Our analysis service is having trouble. Please try again in a moment.",
  [ErrorCode.CLAUDE_RATE_LIMIT]: "We've hit a rate limit. Please wait a minute and try again.",
  [ErrorCode.CLAUDE_SCHEMA_INVALID]: "We got an unexpected response from the analyzer. Please retry.",
  [ErrorCode.PIPELINE_TIMEOUT]: "Analysis took too long and was cancelled.",
  [ErrorCode.UNKNOWN]: "Something went wrong. Please try again.",
};

export class PipelineError extends Error {
  constructor(
    public code: ErrorCode,
    public userMessage: string = USER_MESSAGES[code],
    public step?: StepName,
    public retryable: boolean = false,
    public cause?: unknown,
  ) {
    super(`${code}: ${userMessage}`);
    this.name = 'PipelineError';
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/errors.ts
git commit -m "feat: add error code enum and PipelineError class"
```

---

### Task 1.3: JobStore class

**Files:**
- Create: `lib/storage/job-store.ts`, `lib/storage/job-store.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/storage/job-store.test.ts`:

```ts
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JobStore } from './job-store';

const TEST_ROOT = path.join(process.cwd(), 'data', 'jobs');

describe('JobStore', () => {
  const createdDirs: string[] = [];

  afterEach(async () => {
    for (const dir of createdDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    createdDirs.length = 0;
  });

  it('init() creates a job directory with meta.json and a sortable id', async () => {
    const store = await JobStore.init('https://stripe.com');
    createdDirs.push(store.rootDir);

    expect(store.jobId).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}_stripe-com$/);
    const meta = JSON.parse(await fs.readFile(path.join(store.rootDir, 'meta.json'), 'utf-8'));
    expect(meta.url).toBe('https://stripe.com');
    expect(meta.jobId).toBe(store.jobId);
    expect(meta.status).toBe('running');
  });

  it('init() handles URLs with paths and ports', async () => {
    const store = await JobStore.init('https://www.example.com:8080/some/path?q=1');
    createdDirs.push(store.rootDir);
    expect(store.jobId).toMatch(/_www-example-com$/);
  });

  it('finalize() updates meta.json status', async () => {
    const store = await JobStore.init('https://stripe.com');
    createdDirs.push(store.rootDir);
    await store.finalize('success');
    const meta = JSON.parse(await fs.readFile(path.join(store.rootDir, 'meta.json'), 'utf-8'));
    expect(meta.status).toBe('success');
    expect(meta.finishedAt).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test, confirm failure**

```bash
pnpm test lib/storage/job-store.test.ts
```

Expected: FAIL — class doesn't exist.

- [ ] **Step 3: Implement `lib/storage/job-store.ts`**

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PipelineError, type StepName } from '@/lib/errors';

type FinalStatus = 'success' | 'error';

interface MetaJson {
  url: string;
  jobId: string;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | FinalStatus;
  error?: { code: string; step?: StepName; message: string; cause?: string };
}

const ROOT = path.join(process.cwd(), 'data', 'jobs');

export class JobStore {
  private constructor(
    public readonly jobId: string,
    public readonly rootDir: string,
    public readonly url: string,
  ) {}

  static async init(url: string): Promise<JobStore> {
    const slug = slugifyUrl(url);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').replace(/-\d{3}Z$/, 'Z').slice(0, 19);
    const jobId = `${stamp}_${slug}`;
    const rootDir = path.join(ROOT, jobId);
    await fs.mkdir(rootDir, { recursive: true });
    await fs.mkdir(path.join(rootDir, '01-scrape'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '02-parse'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '03-prompts', '1-identity'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '03-prompts', '2-content'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '03-prompts', '3-uiux'), { recursive: true });

    const meta: MetaJson = {
      url,
      jobId,
      startedAt: new Date().toISOString(),
      status: 'running',
    };
    await fs.writeFile(path.join(rootDir, 'meta.json'), JSON.stringify(meta, null, 2));
    return new JobStore(jobId, rootDir, url);
  }

  async writeScrape(scraped: { screenshot: Buffer; rawHtml: string; metadata: unknown }, strippedHtml: string) {
    const dir = path.join(this.rootDir, '01-scrape');
    await fs.writeFile(path.join(dir, 'screenshot.png'), scraped.screenshot);
    await fs.writeFile(path.join(dir, 'raw.html'), scraped.rawHtml);
    await fs.writeFile(path.join(dir, 'stripped.html'), strippedHtml);
    await fs.writeFile(path.join(dir, 'metadata.json'), JSON.stringify(scraped.metadata, null, 2));
  }

  async writeMetrics(metrics: unknown) {
    await fs.writeFile(path.join(this.rootDir, '02-parse', 'metrics.json'), JSON.stringify(metrics, null, 2));
  }

  async writePrompt(
    name: 'identity' | 'content' | 'uiux',
    request: { system: string; user: string; screenshotPath: string },
    response: unknown,
  ) {
    const slot = { identity: '1-identity', content: '2-content', uiux: '3-uiux' }[name];
    const dir = path.join(this.rootDir, '03-prompts', slot);
    await fs.writeFile(path.join(dir, 'request.json'), JSON.stringify(request, null, 2));
    await fs.writeFile(path.join(dir, 'response.json'), JSON.stringify(response, null, 2));
  }

  async writeReport(report: unknown) {
    await fs.writeFile(path.join(this.rootDir, 'report.json'), JSON.stringify(report, null, 2));
  }

  async finalize(status: FinalStatus, error?: PipelineError) {
    const metaPath = path.join(this.rootDir, 'meta.json');
    const meta: MetaJson = JSON.parse(await fs.readFile(metaPath, 'utf-8'));
    meta.status = status;
    meta.finishedAt = new Date().toISOString();
    if (error) {
      meta.error = {
        code: error.code,
        step: error.step,
        message: error.userMessage,
        cause: error.cause ? String(error.cause) : undefined,
      };
    }
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2));
  }

  screenshotPath(): string {
    return path.join(this.rootDir, '01-scrape', 'screenshot.png');
  }
}

function slugifyUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
  } catch {
    return url.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);
  }
}
```

- [ ] **Step 4: Run tests, confirm pass**

```bash
pnpm test lib/storage/job-store.test.ts
```

Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/storage/job-store.ts lib/storage/job-store.test.ts
git commit -m "feat: add JobStore for filesystem artifact persistence"
```

---

### Task 1.4: JobStore CLI smoke test

**Files:**
- Create: `scripts/test-job-store.ts`

- [ ] **Step 1: Implement script**

```ts
import { JobStore } from '@/lib/storage/job-store';

async function main() {
  const store = await JobStore.init('https://example.com');
  console.log(`Created job: ${store.jobId}`);
  console.log(`Location: ${store.rootDir}`);

  await store.writeMetrics({ smoke: 'test', timestamp: Date.now() });
  await store.finalize('success');

  console.log('OK — inspect with:');
  console.log(`  ls ${store.rootDir}`);
  console.log(`  cat ${store.rootDir}/meta.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

- [ ] **Step 2: Run it**

```bash
pnpm tsx scripts/test-job-store.ts
```

Expected output: prints job id, location, and confirmation. Inspect the resulting `data/jobs/<id>/meta.json` to confirm `status: "success"`.

- [ ] **Step 3: Commit**

```bash
git add scripts/test-job-store.ts
git commit -m "chore: add JobStore smoke-test script"
```

---

## Phase 2 — Scrape (Firecrawl)

### Task 2.1: URL validation

**Files:**
- Create: `lib/pipeline/url.ts`, `lib/pipeline/url.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { validateAndNormalizeUrl } from './url';
import { ErrorCode, PipelineError } from '@/lib/errors';

describe('validateAndNormalizeUrl', () => {
  it('normalizes a hostname without scheme to https://', () => {
    expect(validateAndNormalizeUrl('stripe.com')).toBe('https://stripe.com/');
  });

  it('accepts https://', () => {
    expect(validateAndNormalizeUrl('https://stripe.com')).toBe('https://stripe.com/');
  });

  it('accepts http://', () => {
    expect(validateAndNormalizeUrl('http://example.com')).toBe('http://example.com/');
  });

  it('rejects ftp://', () => {
    expect(() => validateAndNormalizeUrl('ftp://example.com')).toThrowError(
      expect.objectContaining({ code: ErrorCode.INVALID_URL }),
    );
  });

  it('rejects garbage input', () => {
    expect(() => validateAndNormalizeUrl('not a url')).toThrowError(
      expect.objectContaining({ code: ErrorCode.INVALID_URL }),
    );
  });

  it('rejects localhost', () => {
    expect(() => validateAndNormalizeUrl('http://localhost:3000')).toThrowError(PipelineError);
  });

  it('rejects 127.0.0.1', () => {
    expect(() => validateAndNormalizeUrl('http://127.0.0.1')).toThrowError(PipelineError);
  });

  it('rejects 10.x private range', () => {
    expect(() => validateAndNormalizeUrl('http://10.0.0.5')).toThrowError(PipelineError);
  });

  it('rejects 192.168.x', () => {
    expect(() => validateAndNormalizeUrl('http://192.168.1.1')).toThrowError(PipelineError);
  });

  it('rejects 172.16-31.x', () => {
    expect(() => validateAndNormalizeUrl('http://172.20.0.1')).toThrowError(PipelineError);
  });

  it('accepts 172.32.x (outside private range)', () => {
    expect(validateAndNormalizeUrl('http://172.32.0.1')).toBe('http://172.32.0.1/');
  });
});
```

- [ ] **Step 2: Run, confirm failure**

```bash
pnpm test lib/pipeline/url.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement `lib/pipeline/url.ts`**

```ts
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';

const PRIVATE_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

function isPrivateIp(hostname: string): boolean {
  if (PRIVATE_HOSTS.has(hostname)) return true;
  if (/^10\./.test(hostname)) return true;
  if (/^192\.168\./.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true;
  return false;
}

export function validateAndNormalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  const candidate = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  if (!url.hostname || !url.hostname.includes('.')) {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  if (isPrivateIp(url.hostname)) {
    throw new PipelineError(ErrorCode.INVALID_URL, "Local or private URLs can't be analyzed.");
  }
  return url.toString();
}
```

- [ ] **Step 4: Run tests, confirm pass**

```bash
pnpm test lib/pipeline/url.test.ts
```

Expected: PASS (11 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/url.ts lib/pipeline/url.test.ts
git commit -m "feat: add url validation with ssrf guard"
```

---

### Task 2.2: Detection heuristics (bot, login, sparse)

**Files:**
- Create: `lib/pipeline/detect.ts`, `lib/pipeline/detect.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { isBotProtected, isLoginWall, MIN_HTML_LENGTH } from './detect';

const SHORT_CAPTCHA = `
<html><body>
<h1>Just a moment...</h1>
<p>Cloudflare is checking your browser.</p>
</body></html>
`.trim();

const LONG_NORMAL = `<html><body>${'<p>Hello world</p>'.repeat(2000)}</body></html>`;

describe('isBotProtected', () => {
  it('detects cloudflare challenge page', () => {
    expect(isBotProtected({ statusCode: 200, html: SHORT_CAPTCHA })).toBe(true);
  });

  it('detects HTTP 403', () => {
    expect(isBotProtected({ statusCode: 403, html: LONG_NORMAL })).toBe(true);
  });

  it('does not flag a long page with the word "captcha" mentioned in prose', () => {
    const html = `<html><body>${'<p>Our service does not use captcha.</p>'.repeat(2000)}</body></html>`;
    expect(isBotProtected({ statusCode: 200, html })).toBe(false);
  });

  it('does not flag a normal page', () => {
    expect(isBotProtected({ statusCode: 200, html: LONG_NORMAL })).toBe(false);
  });
});

describe('isLoginWall', () => {
  const LOGIN_HTML = `
    <html><head><title>Sign in</title></head>
    <body><form><input type="password" /><button>Login</button></form></body>
    </html>`;

  it('detects login form with login-themed title', () => {
    expect(isLoginWall(LOGIN_HTML, { title: 'Sign in to Notion' })).toBe(true);
  });

  it('detects login form on a sparse page', () => {
    const sparse = '<html><body><form><input type="password" /></form><p>Hi</p></body></html>';
    expect(isLoginWall(sparse, { title: 'Welcome' })).toBe(true);
  });

  it('does not flag a normal page even with a password field hidden in a settings link', () => {
    const rich = `
      <html><head><title>Product page</title></head>
      <body>
      ${'<section><p>Lots of marketing content here describing features.</p></section>'.repeat(20)}
      <form><input type="password" placeholder="hidden" /></form>
      </body></html>`;
    expect(isLoginWall(rich, { title: 'Product page' })).toBe(false);
  });

  it('returns false when no password input is present', () => {
    expect(isLoginWall(LONG_NORMAL, { title: 'Some site' })).toBe(false);
  });
});

describe('MIN_HTML_LENGTH', () => {
  it('is 5000', () => {
    expect(MIN_HTML_LENGTH).toBe(5000);
  });
});
```

- [ ] **Step 2: Run, confirm failure**

```bash
pnpm test lib/pipeline/detect.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement `lib/pipeline/detect.ts`**

```ts
import * as cheerio from 'cheerio';

export const MIN_HTML_LENGTH = 5000;
const BOT_SIGNATURES = /just a moment|attention required|cloudflare|hcaptcha|cf-browser-verification|recaptcha challenge/i;
const LOGIN_TITLE_HINTS = /sign in|log in|login|authenticate/i;

export function isBotProtected(res: { statusCode: number; html: string }): boolean {
  if (res.statusCode === 403) return true;
  return BOT_SIGNATURES.test(res.html) && res.html.length < 20_000;
}

export function isLoginWall(html: string, meta: { title?: string | null }): boolean {
  const $ = cheerio.load(html);
  const hasPasswordInput = $('input[type="password"]').length > 0;
  if (!hasPasswordInput) return false;
  const titleHints = LOGIN_TITLE_HINTS.test(meta.title ?? '');
  const bodyText = $('body').text().trim();
  const sparseContent = bodyText.length < 500;
  return titleHints || sparseContent;
}
```

- [ ] **Step 4: Run tests, confirm pass**

```bash
pnpm test lib/pipeline/detect.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/detect.ts lib/pipeline/detect.test.ts
git commit -m "feat: add bot-protection and login-wall detection heuristics"
```

---

### Task 2.3: Firecrawl client wrapper and scrape function

**Files:**
- Create: `lib/pipeline/scrape.ts`

- [ ] **Step 1: Implement `lib/pipeline/scrape.ts`**

```ts
import FirecrawlApp from '@mendable/firecrawl-js';
import { env } from '@/lib/env';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';
import { isBotProtected, isLoginWall, MIN_HTML_LENGTH } from './detect';

const SCRAPE_TIMEOUT_MS = 30_000;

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

const firecrawl = new FirecrawlApp({ apiKey: env.FIRECRAWL_API_KEY });

async function fetchScreenshot(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch screenshot: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function scrape(url: string, signal?: AbortSignal): Promise<ScrapedPage> {
  const result = await runFirecrawl(url, { waitFor: 2000, signal });
  return await postProcess(url, result, /* allowRetry */ true, signal);
}

async function runFirecrawl(
  url: string,
  opts: { waitFor: number; signal?: AbortSignal },
): Promise<{ html: string; screenshotUrl: string; metadata: any; statusCode: number }> {
  try {
    const res = await Promise.race([
      firecrawl.scrapeUrl(url, {
        formats: ['html', 'screenshot'],
        waitFor: opts.waitFor,
        timeout: SCRAPE_TIMEOUT_MS,
      }),
      abortSignal(opts.signal),
    ]);
    if (!res || !('success' in res) || !res.success) {
      const msg = (res as any)?.error ?? 'unknown firecrawl error';
      throw new PipelineError(
        ErrorCode.FIRECRAWL_API_ERROR,
        USER_MESSAGES[ErrorCode.FIRECRAWL_API_ERROR],
        'scrape',
        true,
        msg,
      );
    }
    return {
      html: res.html ?? '',
      screenshotUrl: (res as any).screenshot ?? '',
      metadata: res.metadata ?? {},
      statusCode: (res.metadata as any)?.statusCode ?? 200,
    };
  } catch (e) {
    if (e instanceof PipelineError) throw e;
    const msg = String(e);
    if (msg.includes('AbortError') || msg.includes('aborted')) {
      throw new PipelineError(ErrorCode.SCRAPE_TIMEOUT, USER_MESSAGES[ErrorCode.SCRAPE_TIMEOUT], 'scrape', true, e);
    }
    if (msg.includes('ENOTFOUND') || msg.includes('DNS')) {
      throw new PipelineError(ErrorCode.UNREACHABLE_URL, USER_MESSAGES[ErrorCode.UNREACHABLE_URL], 'scrape', false, e);
    }
    throw new PipelineError(ErrorCode.FIRECRAWL_API_ERROR, USER_MESSAGES[ErrorCode.FIRECRAWL_API_ERROR], 'scrape', true, e);
  }
}

async function postProcess(
  url: string,
  result: { html: string; screenshotUrl: string; metadata: any; statusCode: number },
  allowRetry: boolean,
  signal?: AbortSignal,
): Promise<ScrapedPage> {
  if (isBotProtected({ statusCode: result.statusCode, html: result.html })) {
    throw new PipelineError(ErrorCode.BOT_PROTECTION, USER_MESSAGES[ErrorCode.BOT_PROTECTION], 'scrape', false);
  }
  if (isLoginWall(result.html, { title: result.metadata?.title })) {
    throw new PipelineError(ErrorCode.LOGIN_WALL, USER_MESSAGES[ErrorCode.LOGIN_WALL], 'scrape', false);
  }
  if (result.html.length < MIN_HTML_LENGTH) {
    if (!allowRetry) {
      throw new PipelineError(ErrorCode.CONTENT_TOO_SPARSE, USER_MESSAGES[ErrorCode.CONTENT_TOO_SPARSE], 'scrape', false);
    }
    const retried = await runFirecrawl(url, { waitFor: 6000, signal });
    return await postProcess(url, retried, /* allowRetry */ false, signal);
  }
  if (!result.screenshotUrl) {
    throw new PipelineError(ErrorCode.FIRECRAWL_API_ERROR, 'Firecrawl returned no screenshot.', 'scrape', true);
  }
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
}

function abortSignal(signal?: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (!signal) return;
    if (signal.aborted) reject(new Error('AbortError'));
    signal.addEventListener('abort', () => reject(new Error('AbortError')));
  });
}
```

Notes:
- We use the higher `waitFor: 6000` on retry instead of a separate Interact session. The Firecrawl SDK doesn't expose Interact in the simple `scrapeUrl` helper; this longer wait achieves the same lazy-load benefit for most sites without managing session lifecycle. The spec's Interact API path remains a future enhancement (tracked in plan §10 open questions).
- All errors funnel into `PipelineError` so the orchestrator's catch is uniform.

- [ ] **Step 2: Smoke test compiles**

```bash
pnpm exec tsc --noEmit
```

Expected: no errors. If `tsc` errors on Cheerio types, ensure `@types/cheerio` is installed (it should be from Phase 0).

- [ ] **Step 3: Commit**

```bash
git add lib/pipeline/scrape.ts
git commit -m "feat: add firecrawl scrape with error funneling"
```

---

### Task 2.4: Scrape CLI script and manual validation

**Files:**
- Create: `scripts/scrape.ts`

- [ ] **Step 1: Implement script**

```ts
import { scrape } from '@/lib/pipeline/scrape';
import { JobStore } from '@/lib/storage/job-store';
import { PipelineError } from '@/lib/errors';
import { validateAndNormalizeUrl } from '@/lib/pipeline/url';

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error('Usage: pnpm tsx scripts/scrape.ts <url>');
    process.exit(1);
  }
  const normalized = validateAndNormalizeUrl(url);
  const store = await JobStore.init(normalized);
  console.log(`Job: ${store.jobId}`);
  console.log(`Folder: ${store.rootDir}\n`);
  try {
    console.log(`Scraping ${normalized}...`);
    const t0 = Date.now();
    const scraped = await scrape(normalized);
    const ms = Date.now() - t0;
    await store.writeScrape({ screenshot: scraped.screenshot, rawHtml: scraped.rawHtml, metadata: scraped.metadata }, '');
    await store.finalize('success');
    console.log(`Done in ${ms}ms`);
    console.log(`HTML size: ${scraped.rawHtml.length} chars`);
    console.log(`Title: ${scraped.metadata.title}`);
    console.log(`Screenshot URL: ${scraped.screenshotUrl}`);
  } catch (e) {
    if (e instanceof PipelineError) {
      await store.finalize('error', e);
      console.error(`FAILED [${e.code}]: ${e.userMessage}`);
      process.exit(1);
    }
    throw e;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

- [ ] **Step 2: Manual validation matrix**

Run each:

```bash
pnpm tsx scripts/scrape.ts stripe.com
# Expected: Done in <10s, HTML > 50KB, screenshot.png written

pnpm tsx scripts/scrape.ts https://www.cloudflare.com/products/turnstile
# A genuinely bot-protected page; if Cloudflare gates this, expect BOT_PROTECTION.
# If Firecrawl bypasses it, that's fine — record observed behavior, move on.

pnpm tsx scripts/scrape.ts https://app.slack.com
# Expected: LOGIN_WALL (or BOT_PROTECTION). Either is acceptable evidence that
# the gate fires for inaccessible pages.

pnpm tsx scripts/scrape.ts https://linear.app
# Heavy SPA — first attempt may be sparse. Expect retry with longer waitFor
# to succeed. Final HTML > 50KB.
```

After each run, inspect:

```bash
ls data/jobs/<id>/01-scrape/
cat data/jobs/<id>/meta.json
```

Confirm:
- `screenshot.png` exists
- `raw.html` size matches console output
- `metadata.json` has the expected title
- `meta.json` status is `success` for happy paths, `error` with the right code for failures

- [ ] **Step 3: Commit**

```bash
git add scripts/scrape.ts
git commit -m "feat: add scrape CLI for manual pipeline validation"
```

---

## Phase 3 — Cheerio parser

### Task 3.1: HTML strip function

**Files:**
- Create: `lib/pipeline/strip.ts`, `lib/pipeline/strip.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { strip } from './strip';

describe('strip', () => {
  it('removes script tags', () => {
    const out = strip('<html><body><h1>Hi</h1><script>alert(1)</script></body></html>');
    expect(out).not.toContain('<script');
    expect(out).toContain('<h1>Hi</h1>');
  });

  it('removes style tags', () => {
    const out = strip('<html><head><style>body{color:red}</style></head><body><p>X</p></body></html>');
    expect(out).not.toContain('<style');
  });

  it('removes svg tags', () => {
    const out = strip('<html><body><p>X</p><svg><path d="M0,0"/></svg></body></html>');
    expect(out).not.toContain('<svg');
  });

  it('removes noscript tags', () => {
    const out = strip('<html><body><noscript>fallback</noscript><p>X</p></body></html>');
    expect(out).not.toContain('<noscript');
  });

  it('removes preload link tags', () => {
    const out = strip('<html><head><link rel="preload" href="x.js"/></head><body><p>X</p></body></html>');
    expect(out).not.toContain('rel="preload"');
  });

  it('removes inline event handlers', () => {
    const out = strip('<html><body><button onclick="run()">X</button></body></html>');
    expect(out).not.toContain('onclick');
  });

  it('removes data-track* and data-analytics* attributes', () => {
    const out = strip('<html><body><a data-track-event="click" data-analytics-id="cta">X</a></body></html>');
    expect(out).not.toContain('data-track-event');
    expect(out).not.toContain('data-analytics-id');
  });

  it('preserves semantic HTML5 tags', () => {
    const html = '<html><body><header>H</header><main><section>S</section></main><footer>F</footer></body></html>';
    const out = strip(html);
    expect(out).toContain('<header>');
    expect(out).toContain('<main>');
    expect(out).toContain('<section>');
    expect(out).toContain('<footer>');
  });
});
```

- [ ] **Step 2: Run, confirm failure**

```bash
pnpm test lib/pipeline/strip.test.ts
```

- [ ] **Step 3: Implement `lib/pipeline/strip.ts`**

```ts
import * as cheerio from 'cheerio';

const EVENT_HANDLER_ATTRS = ['onclick', 'onload', 'onerror', 'onmouseover', 'onmouseout', 'onfocus', 'onblur', 'onchange', 'onsubmit'];

export function strip(rawHtml: string): string {
  const $ = cheerio.load(rawHtml);
  $('script, style, noscript, svg, link[rel="preload"]').remove();

  $('*').each((_, el) => {
    if (el.type !== 'tag') return;
    const node = el as cheerio.Element;
    const attribs = node.attribs ?? {};
    for (const key of Object.keys(attribs)) {
      if (EVENT_HANDLER_ATTRS.includes(key)) {
        delete attribs[key];
      } else if (key.startsWith('data-track') || key.startsWith('data-analytics')) {
        delete attribs[key];
      }
    }
  });

  return $.html();
}
```

- [ ] **Step 4: Run tests, confirm pass**

```bash
pnpm test lib/pipeline/strip.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/strip.ts lib/pipeline/strip.test.ts
git commit -m "feat: add html strip for tracking and noise removal"
```

---

### Task 3.2: Heading hierarchy extractor

**Files:**
- Create: `lib/pipeline/metrics/headings.ts`, `lib/pipeline/metrics/headings.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { extractHeadings } from './headings';
import * as cheerio from 'cheerio';

function $(html: string) { return cheerio.load(html); }

describe('extractHeadings', () => {
  it('reports presence and count of h1', () => {
    const out = extractHeadings($('<html><body><h1>Title</h1><h2>Sub</h2></body></html>'));
    expect(out.has_h1).toBe(true);
    expect(out.h1_count).toBe(1);
    expect(out.outline).toEqual([
      { level: 1, text: 'Title' },
      { level: 2, text: 'Sub' },
    ]);
  });

  it('reports has_h1 false when no h1 is present', () => {
    const out = extractHeadings($('<html><body><h2>Sub</h2></body></html>'));
    expect(out.has_h1).toBe(false);
    expect(out.h1_count).toBe(0);
  });

  it('flags non-logical order (h1 → h3)', () => {
    const out = extractHeadings($('<html><body><h1>A</h1><h3>B</h3></body></html>'));
    expect(out.is_logical).toBe(false);
  });

  it('allows monotonic descent (h1 → h2 → h3)', () => {
    const out = extractHeadings($('<html><body><h1>A</h1><h2>B</h2><h3>C</h3></body></html>'));
    expect(out.is_logical).toBe(true);
  });

  it('allows ascending steps (h3 → h2)', () => {
    const out = extractHeadings($('<html><body><h1>A</h1><h3>B</h3><h2>C</h2></body></html>'));
    // The h1 → h3 jump is still a violation; h3 → h2 is fine.
    expect(out.is_logical).toBe(false);
  });

  it('truncates very long heading text to 100 chars', () => {
    const long = 'x'.repeat(200);
    const out = extractHeadings($(`<html><body><h1>${long}</h1></body></html>`));
    expect(out.outline[0].text.length).toBe(100);
  });
});
```

- [ ] **Step 2: Run, confirm failure**

- [ ] **Step 3: Implement `lib/pipeline/metrics/headings.ts`**

```ts
import type { CheerioAPI } from 'cheerio';

export interface HeadingHierarchy {
  has_h1: boolean;
  h1_count: number;
  outline: { level: number; text: string }[];
  is_logical: boolean;
}

export function extractHeadings($: CheerioAPI): HeadingHierarchy {
  const outline: { level: number; text: string }[] = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tag = (el as any).tagName as string;
    const level = Number(tag[1]);
    const text = $(el).text().trim().slice(0, 100);
    outline.push({ level, text });
  });
  const h1s = outline.filter((h) => h.level === 1);

  let isLogical = true;
  for (let i = 1; i < outline.length; i++) {
    if (outline[i].level > outline[i - 1].level + 1) {
      isLogical = false;
      break;
    }
  }

  return {
    has_h1: h1s.length > 0,
    h1_count: h1s.length,
    outline,
    is_logical: isLogical,
  };
}
```

- [ ] **Step 4: Run tests, confirm pass**

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/metrics/headings.ts lib/pipeline/metrics/headings.test.ts
git commit -m "feat: add heading hierarchy metric"
```

---

### Task 3.3: Color contrast samples

**Files:**
- Create: `lib/pipeline/metrics/contrast.ts`, `lib/pipeline/metrics/contrast.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { extractContrast } from './contrast';
import * as cheerio from 'cheerio';

function $(html: string) { return cheerio.load(html); }

describe('extractContrast', () => {
  it('extracts a sample from inline color + background-color', () => {
    const out = extractContrast($('<p style="color: #000; background-color: #fff">Hi</p>'));
    expect(out.samples.length).toBe(1);
    expect(out.samples[0].ratio).toBeCloseTo(21, 0);
    expect(out.samples[0].passes_aa).toBe(true);
  });

  it('flags low contrast', () => {
    const out = extractContrast($('<p style="color: #888; background-color: #999">Hi</p>'));
    expect(out.samples[0].passes_aa).toBe(false);
    expect(out.fail_count).toBe(1);
  });

  it('returns empty samples when nothing has explicit color', () => {
    const out = extractContrast($('<p>Hello</p>'));
    expect(out.samples).toEqual([]);
    expect(out.avg_ratio).toBe(0);
    expect(out.fail_count).toBe(0);
  });

  it('caps samples at 30', () => {
    const items = '<p style="color:#000;background-color:#fff">x</p>'.repeat(50);
    const out = extractContrast($(`<html><body>${items}</body></html>`));
    expect(out.samples.length).toBe(30);
  });

  it('ignores elements with only foreground or only background', () => {
    const out = extractContrast($('<p style="color: #000">no bg</p>'));
    expect(out.samples.length).toBe(0);
  });
});
```

- [ ] **Step 2: Run, confirm failure**

- [ ] **Step 3: Implement `lib/pipeline/metrics/contrast.ts`**

```ts
import type { CheerioAPI } from 'cheerio';

export interface ContrastSample { fg: string; bg: string; ratio: number; passes_aa: boolean; }
export interface ContrastReport { samples: ContrastSample[]; avg_ratio: number; fail_count: number; }

const MAX_SAMPLES = 30;

export function extractContrast($: CheerioAPI): ContrastReport {
  const samples: ContrastSample[] = [];
  $('[style]').each((_, el) => {
    if (samples.length >= MAX_SAMPLES) return false;
    const style = $(el).attr('style') ?? '';
    const fg = parseColorDecl(style, /(?:^|;)\s*color\s*:\s*([^;]+)/i);
    const bg = parseColorDecl(style, /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    if (!fg || !bg) return;
    const ratio = contrastRatio(fg, bg);
    if (!Number.isFinite(ratio)) return;
    samples.push({ fg: fg.hex, bg: bg.hex, ratio: round(ratio, 2), passes_aa: ratio >= 4.5 });
  });
  const avg_ratio = samples.length ? round(samples.reduce((s, x) => s + x.ratio, 0) / samples.length, 2) : 0;
  const fail_count = samples.filter((s) => !s.passes_aa).length;
  return { samples, avg_ratio, fail_count };
}

function parseColorDecl(style: string, re: RegExp): { hex: string; rgb: [number, number, number] } | null {
  const match = re.exec(style);
  if (!match) return null;
  return parseColor(match[1].trim());
}

function parseColor(input: string): { hex: string; rgb: [number, number, number] } | null {
  const hexMatch = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return { hex: `#${hex.toLowerCase()}`, rgb: [r, g, b] };
  }
  const rgbMatch = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(input);
  if (rgbMatch) {
    const r = +rgbMatch[1], g = +rgbMatch[2], b = +rgbMatch[3];
    return { hex: rgbToHex(r, g, b), rgb: [r, g, b] };
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const norm = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

function contrastRatio(fg: { rgb: [number, number, number] }, bg: { rgb: [number, number, number] }): number {
  const l1 = relLuminance(fg.rgb);
  const l2 = relLuminance(bg.rgb);
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

function round(n: number, places: number) {
  const p = 10 ** places;
  return Math.round(n * p) / p;
}
```

- [ ] **Step 4: Run tests, confirm pass**

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/metrics/contrast.ts lib/pipeline/metrics/contrast.test.ts
git commit -m "feat: add wcag contrast sampling from inline styles"
```

---

### Task 3.4: Fonts, palette, and buttons extractors

**Files:**
- Create: `lib/pipeline/metrics/fonts.ts`, `lib/pipeline/metrics/palette.ts`, `lib/pipeline/metrics/buttons.ts`, plus one combined test file `lib/pipeline/metrics/visual.test.ts`

- [ ] **Step 1: Implement `lib/pipeline/metrics/fonts.ts`**

```ts
import type { CheerioAPI } from 'cheerio';

export interface FontsReport { families: string[]; sizes: number[]; }

export function extractFonts($: CheerioAPI): FontsReport {
  const families = new Set<string>();
  const sizes = new Set<number>();

  const collect = (decl: string) => {
    const famMatch = /font-family\s*:\s*([^;]+)/i.exec(decl);
    if (famMatch) {
      famMatch[1].split(',').forEach((f) => {
        const cleaned = f.trim().replace(/['"]/g, '');
        if (cleaned) families.add(cleaned);
      });
    }
    const sizeMatches = decl.matchAll(/font-size\s*:\s*([0-9.]+)px/gi);
    for (const m of sizeMatches) sizes.add(Math.round(parseFloat(m[1])));
  };

  $('[style]').each((_, el) => collect($(el).attr('style') ?? ''));
  $('style').each((_, el) => collect($(el).html() ?? ''));

  return {
    families: [...families].slice(0, 20),
    sizes: [...sizes].sort((a, b) => a - b),
  };
}
```

- [ ] **Step 2: Implement `lib/pipeline/metrics/palette.ts`**

```ts
import type { CheerioAPI } from 'cheerio';
import { converter, differenceCiede2000, parse as parseCuloriColor } from 'culori';

const toLab = converter('lab');
const dE = differenceCiede2000();
const CLUSTER_THRESHOLD = 10;
const MAX_COLORS = 20;

export interface PaletteReport { colors: string[]; count: number; }

export function extractPalette($: CheerioAPI): PaletteReport {
  const refs = new Set<string>();

  const collect = (text: string) => {
    const hex = text.matchAll(/#([0-9a-f]{3}|[0-9a-f]{6})\b/gi);
    for (const m of hex) refs.add('#' + m[1].toLowerCase());
    const rgb = text.matchAll(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/gi);
    for (const m of rgb) refs.add(m[0].toLowerCase() + ')');
  };

  $('[style]').each((_, el) => collect($(el).attr('style') ?? ''));
  $('style').each((_, el) => collect($(el).html() ?? ''));

  const labs: { src: string; lab: any }[] = [];
  for (const ref of refs) {
    const parsed = parseCuloriColor(ref);
    if (!parsed) continue;
    const lab = toLab(parsed);
    if (!lab) continue;
    labs.push({ src: ref, lab });
  }

  const clusters: { rep: string; lab: any }[] = [];
  for (const { src, lab } of labs) {
    const match = clusters.find((c) => dE(c.lab, lab) < CLUSTER_THRESHOLD);
    if (!match) clusters.push({ rep: src, lab });
  }

  return {
    colors: clusters.slice(0, MAX_COLORS).map((c) => c.rep),
    count: clusters.length,
  };
}
```

- [ ] **Step 3: Implement `lib/pipeline/metrics/buttons.ts`**

```ts
import type { CheerioAPI } from 'cheerio';

export interface ButtonsReport { variants: number; styles: string[]; }

export function extractButtons($: CheerioAPI): ButtonsReport {
  const signatures = new Map<string, number>();
  $('button, [role="button"], a.btn, a.button').each((_, el) => {
    const sig = ((($(el).attr('class') ?? '') + '|' + ($(el).attr('style') ?? '')).trim());
    if (!sig || sig === '|') return;
    signatures.set(sig, (signatures.get(sig) ?? 0) + 1);
  });
  return {
    variants: signatures.size,
    styles: [...signatures.keys()].slice(0, 10),
  };
}
```

- [ ] **Step 4: Write test `lib/pipeline/metrics/visual.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import * as cheerio from 'cheerio';
import { extractFonts } from './fonts';
import { extractPalette } from './palette';
import { extractButtons } from './buttons';

const $ = (html: string) => cheerio.load(html);

describe('extractFonts', () => {
  it('collects families from inline styles', () => {
    const out = extractFonts($('<p style="font-family: Inter, sans-serif">x</p>'));
    expect(out.families).toContain('Inter');
    expect(out.families).toContain('sans-serif');
  });

  it('collects sizes', () => {
    const out = extractFonts($('<p style="font-size: 14px">x</p><h1 style="font-size: 32px">y</h1>'));
    expect(out.sizes).toEqual([14, 32]);
  });

  it('collects from <style> blocks', () => {
    const out = extractFonts($('<style>.a{font-family:Roboto;font-size:18px}</style><div>x</div>'));
    expect(out.families).toContain('Roboto');
    expect(out.sizes).toContain(18);
  });
});

describe('extractPalette', () => {
  it('clusters near-duplicate colors', () => {
    const out = extractPalette($('<style>.a{color:#ff0000}.b{color:#fe0101}</style><p>x</p>'));
    expect(out.count).toBe(1);
  });

  it('keeps distinct colors separate', () => {
    const out = extractPalette($('<style>.a{color:#ff0000}.b{color:#00ff00}.c{color:#0000ff}</style><p>x</p>'));
    expect(out.count).toBeGreaterThanOrEqual(3);
  });
});

describe('extractButtons', () => {
  it('counts distinct class signatures', () => {
    const out = extractButtons($('<button class="primary">A</button><button class="primary">B</button><button class="secondary">C</button>'));
    expect(out.variants).toBe(2);
  });

  it('treats <a class="btn"> as a button', () => {
    const out = extractButtons($('<a class="btn primary">Go</a>'));
    expect(out.variants).toBe(1);
  });

  it('ignores buttons with no class or style', () => {
    const out = extractButtons($('<button>nope</button>'));
    expect(out.variants).toBe(0);
  });
});
```

- [ ] **Step 5: Run all parser tests**

```bash
pnpm test lib/pipeline/metrics
```

Expected: PASS for all.

- [ ] **Step 6: Commit**

```bash
git add lib/pipeline/metrics
git commit -m "feat: add fonts, palette, and button metric extractors"
```

---

### Task 3.5: Combined parse entrypoint

**Files:**
- Create: `lib/pipeline/parse.ts`
- Create: `lib/schemas/metrics.ts`

- [ ] **Step 1: Create the schema file `lib/schemas/metrics.ts`**

```ts
import { z } from 'zod';

export const TechnicalMetricsSchema = z.object({
  heading_hierarchy: z.object({
    has_h1: z.boolean(),
    h1_count: z.number(),
    outline: z.array(z.object({ level: z.number(), text: z.string() })),
    is_logical: z.boolean(),
  }),
  color_contrast: z.object({
    samples: z.array(z.object({
      fg: z.string(),
      bg: z.string(),
      ratio: z.number(),
      passes_aa: z.boolean(),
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

export type TechnicalMetrics = z.infer<typeof TechnicalMetricsSchema>;
```

- [ ] **Step 2: Implement `lib/pipeline/parse.ts`**

```ts
import * as cheerio from 'cheerio';
import { strip } from './strip';
import { extractHeadings } from './metrics/headings';
import { extractContrast } from './metrics/contrast';
import { extractFonts } from './metrics/fonts';
import { extractPalette } from './metrics/palette';
import { extractButtons } from './metrics/buttons';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export function parsePage(rawHtml: string): { strippedHtml: string; metrics: TechnicalMetrics } {
  const strippedHtml = strip(rawHtml);
  const $ = cheerio.load(strippedHtml);
  const metrics: TechnicalMetrics = {
    heading_hierarchy: extractHeadings($),
    color_contrast: extractContrast($),
    fonts: extractFonts($),
    palette: extractPalette($),
    buttons: extractButtons($),
  };
  return { strippedHtml, metrics };
}
```

- [ ] **Step 3: Commit**

```bash
git add lib/pipeline/parse.ts lib/schemas/metrics.ts
git commit -m "feat: add parse entrypoint composing all metric extractors"
```

---

### Task 3.6: Parse CLI script and manual validation

**Files:**
- Create: `scripts/parse.ts`

- [ ] **Step 1: Implement script**

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parsePage } from '@/lib/pipeline/parse';

async function main() {
  const jobId = process.argv[2];
  if (!jobId) {
    console.error('Usage: pnpm tsx scripts/parse.ts <job_id>');
    process.exit(1);
  }
  const dir = path.join(process.cwd(), 'data', 'jobs', jobId);
  const rawHtml = await fs.readFile(path.join(dir, '01-scrape', 'raw.html'), 'utf-8');
  const { strippedHtml, metrics } = parsePage(rawHtml);
  await fs.writeFile(path.join(dir, '01-scrape', 'stripped.html'), strippedHtml);
  await fs.writeFile(path.join(dir, '02-parse', 'metrics.json'), JSON.stringify(metrics, null, 2));
  console.log(`Wrote stripped HTML (${strippedHtml.length} chars) and metrics.json`);
  console.log(JSON.stringify(metrics, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Run against an existing scrape job**

```bash
pnpm tsx scripts/parse.ts <job_id_from_phase_2>
cat data/jobs/<job_id>/02-parse/metrics.json | python3 -m json.tool
```

Expected: metrics JSON shows reasonable values — outline matches the page's heading structure, fonts list has 1-5 families, palette has 3-15 clusters, buttons has 1-5 variants. For Tailwind sites, contrast samples list may be empty (expected — addressed by Claude vision later).

- [ ] **Step 3: Commit**

```bash
git add scripts/parse.ts
git commit -m "feat: add parse CLI for manual metric inspection"
```

---

## Phase 4 — Prompt 1 (identity / calibration)

### Task 4.1: Shared report schemas

**Files:**
- Create: `lib/schemas/report.ts`

- [ ] **Step 1: Implement schema file**

```ts
import { z } from 'zod';
import { TechnicalMetricsSchema } from './metrics';

export const ScoredItem = z.object({
  score: z.number().int().min(1).max(10),
  reasoning: z.string(),
  recommendations: z.array(z.string()),
});

export const Finding = z.object({
  priority: z.enum(['critical', 'important', 'improvement']),
  text: z.string(),
});

export const Calibration = z.object({
  site_type: z.string(),
  target_audience: z.string(),
  conversion_goal: z.string(),
  expected_patterns: z.array(z.string()),
  expected_sections: z.array(z.string()),
  confidence_score: z.number().min(0).max(1),
});

export const ContentSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});

export const ContentAnalysis = z.object({
  overall_content_score: z.number().int().min(1).max(10),
  funnel_logic: ScoredItem,
  message_hierarchy: ScoredItem,
  content_completeness: ScoredItem,
  sections: z.array(ContentSection),
  findings: z.array(Finding),
});

export const UIUXSectionScore = z.object({
  name: z.string(),
  uiux: ScoredItem,
});

export const UIUXAnalysis = z.object({
  overall_uiux_score: z.number().int().min(1).max(10),
  visual_hierarchy: ScoredItem,
  cta_clarity: ScoredItem,
  whitespace: ScoredItem,
  visual_consistency: ScoredItem,
  navigation: ScoredItem,
  sections: z.array(UIUXSectionScore),
  findings: z.array(Finding),
});

export const MergedSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  uiux: ScoredItem.nullable(),
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});

export const Report = z.object({
  jobId: z.string(),
  url: z.string().url(),
  screenshotUrl: z.string(),
  metadata: z.object({
    title: z.string(),
    description: z.string().nullable(),
  }),
  calibration: Calibration,
  technical_metrics: TechnicalMetricsSchema,
  overall: z.object({
    general_score: z.number().int().min(1).max(10),
    content_score: z.number().int().min(1).max(10),
    uiux_score: z.number().int().min(1).max(10),
    top_findings: z.array(Finding),
  }),
  sections: z.array(MergedSection),
  disclaimer: z.string(),
});

export type CalibrationT = z.infer<typeof Calibration>;
export type ContentAnalysisT = z.infer<typeof ContentAnalysis>;
export type ContentSectionT = z.infer<typeof ContentSection>;
export type UIUXAnalysisT = z.infer<typeof UIUXAnalysis>;
export type UIUXSectionScoreT = z.infer<typeof UIUXSectionScore>;
export type MergedSectionT = z.infer<typeof MergedSection>;
export type FindingT = z.infer<typeof Finding>;
export type ReportT = z.infer<typeof Report>;
```

- [ ] **Step 2: Commit**

```bash
git add lib/schemas/report.ts
git commit -m "feat: add zod schemas for calibration, analyses, and report"
```

---

### Task 4.2: Identity prompt definition

**Files:**
- Create: `lib/prompts/identity.ts`

- [ ] **Step 1: Implement prompt file**

```ts
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export const IDENTITY_SYSTEM = `You are a web design analyst. Your job is to identify what kind of landing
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
type. Never refuse or ask for clarification.`;

export interface IdentityUserInput {
  url: string;
  title: string;
  description: string | null;
  ogDescription: string | null;
  metrics: TechnicalMetrics;
  strippedHtmlExcerpt: string;
}

export function buildIdentityUserText(input: IdentityUserInput): string {
  const m = input.metrics;
  const headingCount = m.heading_hierarchy.outline.length;
  const maxLevel = headingCount ? Math.max(...m.heading_hierarchy.outline.map((h) => h.level)) : 0;
  return `URL: ${input.url}

Page metadata:
  Title: ${input.title}
  Description: ${input.description ?? '(none)'}
  OG Description: ${input.ogDescription ?? '(none)'}

Technical metrics summary:
  Headings: H1×${m.heading_hierarchy.h1_count}, outline depth ${maxLevel}, ${headingCount} headings total
  Fonts: ${m.fonts.families.length} families, ${m.fonts.sizes.length} distinct sizes
  Palette: ${m.palette.count} distinct color clusters
  Buttons: ${m.buttons.variants} visual variants

Stripped HTML excerpt (first ~6KB):
${input.strippedHtmlExcerpt}`;
}

export function excerptHtml(strippedHtml: string, maxBytes = 6000): string {
  if (strippedHtml.length <= maxBytes) return strippedHtml;
  return strippedHtml.slice(0, maxBytes) + '\n<!-- truncated -->';
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/prompts/identity.ts
git commit -m "feat: add identity prompt template"
```

---

### Task 4.3: runIdentity function

**Files:**
- Create: `lib/pipeline/analyze.ts`

- [ ] **Step 1: Implement analyze module with runIdentity**

```ts
import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { Calibration, type CalibrationT } from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';
import type { ScrapedPage } from './scrape';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import { IDENTITY_SYSTEM, buildIdentityUserText, excerptHtml } from '@/lib/prompts/identity';
import { JobStore } from '@/lib/storage/job-store';

const MODEL = anthropic('claude-opus-4-7');

export async function runIdentity(
  scraped: ScrapedPage,
  metrics: TechnicalMetrics,
  strippedHtml: string,
  store: JobStore,
  signal?: AbortSignal,
): Promise<CalibrationT> {
  const userText = buildIdentityUserText({
    url: scraped.metadata.sourceUrl,
    title: scraped.metadata.title,
    description: scraped.metadata.description,
    ogDescription: scraped.metadata.ogDescription,
    metrics,
    strippedHtmlExcerpt: excerptHtml(strippedHtml),
  });
  const response = await callClaude({
    system: IDENTITY_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: Calibration,
    step: 'identity',
    signal,
  });
  await store.writePrompt(
    'identity',
    { system: IDENTITY_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    response,
  );
  return response;
}

interface ClaudeCallArgs<S extends Parameters<typeof generateObject>[0]['schema']> {
  system: string;
  userText: string;
  screenshot: Buffer;
  schema: S;
  step: StepName;
  signal?: AbortSignal;
}

export async function callClaude<S extends Parameters<typeof generateObject>[0]['schema']>(
  args: ClaudeCallArgs<S>,
): Promise<any> {
  try {
    const { object } = await generateObject({
      model: MODEL,
      schema: args.schema,
      messages: [
        { role: 'system', content: args.system },
        {
          role: 'user',
          content: [
            { type: 'text', text: args.userText },
            { type: 'image', image: args.screenshot },
          ],
        },
      ],
      maxRetries: 2,
      abortSignal: args.signal,
    });
    return object;
  } catch (e: any) {
    const code = mapClaudeError(e);
    throw new PipelineError(code, USER_MESSAGES[code], args.step, isRetryable(code), e);
  }
}

function mapClaudeError(e: any): ErrorCode {
  if (e?.name === 'AbortError' || String(e).includes('aborted')) return ErrorCode.PIPELINE_TIMEOUT;
  const status = e?.statusCode ?? e?.status;
  if (status === 429) return ErrorCode.CLAUDE_RATE_LIMIT;
  if (typeof status === 'number' && status >= 500) return ErrorCode.CLAUDE_API_ERROR;
  if (e?.name === 'AI_NoObjectGeneratedError') return ErrorCode.CLAUDE_SCHEMA_INVALID;
  return ErrorCode.CLAUDE_API_ERROR;
}

function isRetryable(code: ErrorCode): boolean {
  return code === ErrorCode.CLAUDE_RATE_LIMIT
    || code === ErrorCode.CLAUDE_API_ERROR
    || code === ErrorCode.CLAUDE_SCHEMA_INVALID
    || code === ErrorCode.PIPELINE_TIMEOUT;
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/pipeline/analyze.ts
git commit -m "feat: add runIdentity calling claude with structured output"
```

---

### Task 4.4: Identity CLI script and manual validation

**Files:**
- Create: `scripts/identity.ts`

- [ ] **Step 1: Implement script**

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JobStore } from '@/lib/storage/job-store';
import { runIdentity } from '@/lib/pipeline/analyze';
import { parsePage } from '@/lib/pipeline/parse';
import type { ScrapedPage } from '@/lib/pipeline/scrape';

async function loadJob(jobId: string): Promise<{ scraped: ScrapedPage; strippedHtml: string; storeRoot: string }> {
  const dir = path.join(process.cwd(), 'data', 'jobs', jobId);
  const rawHtml = await fs.readFile(path.join(dir, '01-scrape', 'raw.html'), 'utf-8');
  const screenshot = await fs.readFile(path.join(dir, '01-scrape', 'screenshot.png'));
  const meta = JSON.parse(await fs.readFile(path.join(dir, '01-scrape', 'metadata.json'), 'utf-8'));
  const { strippedHtml } = parsePage(rawHtml);
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    rawHtml,
    metadata: {
      title: meta.title ?? '',
      description: meta.description ?? null,
      ogDescription: meta.ogDescription ?? null,
      sourceUrl: meta.sourceUrl ?? '',
    },
  };
  return { scraped, strippedHtml, storeRoot: dir };
}

async function main() {
  const jobId = process.argv[2];
  if (!jobId) {
    console.error('Usage: pnpm tsx scripts/identity.ts <job_id>');
    process.exit(1);
  }
  const { scraped, strippedHtml } = await loadJob(jobId);
  const store = await reattachStore(jobId);
  const metrics = JSON.parse(await fs.readFile(path.join(store.rootDir, '02-parse', 'metrics.json'), 'utf-8'));
  console.log('Running Prompt 1 (identity)...');
  const t0 = Date.now();
  const calibration = await runIdentity(scraped, metrics, strippedHtml, store);
  console.log(`Done in ${Date.now() - t0}ms`);
  console.log(JSON.stringify(calibration, null, 2));
}

async function reattachStore(jobId: string): Promise<JobStore> {
  const dir = path.join(process.cwd(), 'data', 'jobs', jobId);
  const meta = JSON.parse(await fs.readFile(path.join(dir, 'meta.json'), 'utf-8'));
  // Bypass init: synthesize a JobStore that points at the existing directory.
  return Object.assign(Object.create(JobStore.prototype), { jobId, rootDir: dir, url: meta.url }) as JobStore;
}

main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Manual validation**

Use a job created by the scrape CLI (Phase 2). Make sure to also run `pnpm tsx scripts/parse.ts <job_id>` first so `metrics.json` exists.

```bash
pnpm tsx scripts/parse.ts <stripe-job-id>
pnpm tsx scripts/identity.ts <stripe-job-id>
```

Expected output: JSON with reasonable `site_type` ("payment platform landing" or similar), `expected_sections` like `["Hero", "Customer Logos", "Features", ...]`, and `confidence_score >= 0.7` for a clear page like Stripe. Repeat for 2 more sites (e.g. linear.app, vercel.com).

- [ ] **Step 3: Iterate on the prompt if needed**

If outputs look wrong (e.g. site_type too generic, expected_sections in wrong order, low confidence on clear pages), tweak `IDENTITY_SYSTEM` in `lib/prompts/identity.ts` and re-run. The cached `request.json` makes replay easy.

- [ ] **Step 4: Commit (only if prompt changes were made)**

```bash
git add scripts/identity.ts lib/prompts/identity.ts
git commit -m "feat: add identity CLI and tune calibration prompt"
```

If no prompt changes, only the script is staged:

```bash
git add scripts/identity.ts
git commit -m "feat: add identity CLI for manual prompt validation"
```

---

## Phase 5 — Prompts 2 & 3 (content + UI/UX, parallel)

### Task 5.1: Content prompt definition

**Files:**
- Create: `lib/prompts/content.ts`

- [ ] **Step 1: Implement**

```ts
import type { CalibrationT } from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export const CONTENT_SYSTEM = `You are a content & flow analyst. You evaluate the page against the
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

Output strict JSON per the schema. All scores are integers 1-10.`;

export interface ContentUserInput {
  calibration: CalibrationT;
  metrics: TechnicalMetrics;
  strippedHtml: string;
}

export function buildContentUserText(input: ContentUserInput): string {
  return `Calibration:
${JSON.stringify(input.calibration, null, 2)}

Technical metrics:
${JSON.stringify(input.metrics, null, 2)}

Stripped HTML:
${input.strippedHtml}`;
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/prompts/content.ts
git commit -m "feat: add content analysis prompt template"
```

---

### Task 5.2: UI/UX prompt definition

**Files:**
- Create: `lib/prompts/uiux.ts`

- [ ] **Step 1: Implement**

```ts
import type { CalibrationT } from '@/lib/schemas/report';

export const UIUX_SYSTEM = `You are a UI/UX analyst. You evaluate the page's visual design against the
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

Output strict JSON per the schema. All scores are integers 1-10.`;

export function buildUIUXUserText(calibration: CalibrationT): string {
  return `Calibration:
${JSON.stringify(calibration, null, 2)}`;
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/prompts/uiux.ts
git commit -m "feat: add ui/ux analysis prompt template"
```

---

### Task 5.3: runContent and runUIUX

**Files:**
- Modify: `lib/pipeline/analyze.ts`

- [ ] **Step 1: Append to `lib/pipeline/analyze.ts`**

Add these exports below `runIdentity`:

```ts
import { ContentAnalysis, type ContentAnalysisT, UIUXAnalysis, type UIUXAnalysisT } from '@/lib/schemas/report';
import { CONTENT_SYSTEM, buildContentUserText } from '@/lib/prompts/content';
import { UIUX_SYSTEM, buildUIUXUserText } from '@/lib/prompts/uiux';

export async function runContent(
  scraped: ScrapedPage,
  metrics: TechnicalMetrics,
  calibration: CalibrationT,
  strippedHtml: string,
  store: JobStore,
  signal?: AbortSignal,
): Promise<ContentAnalysisT> {
  const userText = buildContentUserText({ calibration, metrics, strippedHtml });
  const response = await callClaude({
    system: CONTENT_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: ContentAnalysis,
    step: 'content',
    signal,
  });
  await store.writePrompt(
    'content',
    { system: CONTENT_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    response,
  );
  return response;
}

export async function runUIUX(
  scraped: ScrapedPage,
  calibration: CalibrationT,
  store: JobStore,
  signal?: AbortSignal,
): Promise<UIUXAnalysisT> {
  const userText = buildUIUXUserText(calibration);
  const response = await callClaude({
    system: UIUX_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: UIUXAnalysis,
    step: 'uiux',
    signal,
  });
  await store.writePrompt(
    'uiux',
    { system: UIUX_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    response,
  );
  return response;
}
```

(Move the existing imports for `Calibration`, `ScrapedPage`, etc. to the top of the file alongside these new imports — don't leave duplicates.)

- [ ] **Step 2: Commit**

```bash
git add lib/pipeline/analyze.ts
git commit -m "feat: add runContent and runUIUX for prompts 2 and 3"
```

---

### Task 5.4: Section merge and report builder

**Files:**
- Create: `lib/pipeline/report.ts`, `lib/pipeline/report.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { mergeSections, buildReport, deriveOverall } from './report';
import type { ContentAnalysisT, UIUXAnalysisT, CalibrationT } from '@/lib/schemas/report';

const sampleContent: ContentAnalysisT = {
  overall_content_score: 8,
  funnel_logic:        { score: 8, reasoning: 'r', recommendations: [] },
  message_hierarchy:   { score: 7, reasoning: 'r', recommendations: [] },
  content_completeness:{ score: 9, reasoning: 'r', recommendations: [] },
  sections: [
    { name: 'Hero',     role: 'value prop',  content: { score: 9, reasoning: 'r', recommendations: [] }, positives: [], negatives: [], suggestions: [] },
    { name: 'Features', role: 'list',        content: { score: 7, reasoning: 'r', recommendations: [] }, positives: [], negatives: [], suggestions: [] },
  ],
  findings: [
    { priority: 'critical',   text: 'fix CTA' },
    { priority: 'important',  text: 'reword headline' },
  ],
};

const sampleUiUx: UIUXAnalysisT = {
  overall_uiux_score: 7,
  visual_hierarchy:    { score: 8, reasoning: 'r', recommendations: [] },
  cta_clarity:         { score: 6, reasoning: 'r', recommendations: [] },
  whitespace:          { score: 7, reasoning: 'r', recommendations: [] },
  visual_consistency:  { score: 8, reasoning: 'r', recommendations: [] },
  navigation:          { score: 7, reasoning: 'r', recommendations: [] },
  sections: [
    { name: 'hero',     uiux: { score: 8, reasoning: 'r', recommendations: [] } },
    { name: 'Pricing',  uiux: { score: 6, reasoning: 'r', recommendations: [] } },
  ],
  findings: [
    { priority: 'improvement', text: 'increase spacing' },
  ],
};

const sampleCalibration: CalibrationT = {
  site_type: 'saas landing',
  target_audience: 'devs',
  conversion_goal: 'trial',
  expected_patterns: [],
  expected_sections: ['Hero', 'Features', 'Pricing'],
  confidence_score: 0.9,
};

describe('mergeSections', () => {
  it('merges uiux into content sections by case-insensitive name', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[0].uiux?.score).toBe(8);
  });

  it('returns uiux:null when no match', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[1].uiux).toBeNull();
  });
});

describe('deriveOverall', () => {
  it('averages content and uiux scores rounded', () => {
    const overall = deriveOverall(sampleContent, sampleUiUx);
    expect(overall.content_score).toBe(8);
    expect(overall.uiux_score).toBe(7);
    expect(overall.general_score).toBe(8);
  });

  it('orders findings critical > important > improvement', () => {
    const overall = deriveOverall(sampleContent, sampleUiUx);
    expect(overall.top_findings[0].priority).toBe('critical');
    expect(overall.top_findings[1].priority).toBe('important');
    expect(overall.top_findings[2].priority).toBe('improvement');
  });

  it('caps top_findings at 5', () => {
    const many: ContentAnalysisT = { ...sampleContent, findings: Array.from({ length: 8 }, (_, i) => ({ priority: 'critical', text: `f${i}` })) };
    const overall = deriveOverall(many, sampleUiUx);
    expect(overall.top_findings.length).toBe(5);
  });
});

describe('buildReport', () => {
  it('produces a Report with disclaimer', () => {
    const report = buildReport({
      jobId: 'abc',
      url: 'https://example.com',
      screenshotUrl: 'https://cdn/x.png',
      metadata: { title: 't', description: 'd' },
      calibration: sampleCalibration,
      technical_metrics: { heading_hierarchy: { has_h1: true, h1_count: 1, outline: [], is_logical: true },
        color_contrast: { samples: [], avg_ratio: 0, fail_count: 0 },
        fonts: { families: [], sizes: [] },
        palette: { colors: [], count: 0 },
        buttons: { variants: 0, styles: [] } },
      content: sampleContent,
      uiux: sampleUiUx,
    });
    expect(report.disclaimer).toMatch(/static capture/i);
    expect(report.sections.length).toBe(2);
    expect(report.overall.general_score).toBe(8);
  });
});
```

- [ ] **Step 2: Run, confirm failure**

- [ ] **Step 3: Implement `lib/pipeline/report.ts`**

```ts
import type {
  CalibrationT, ContentAnalysisT, ContentSectionT, FindingT,
  MergedSectionT, ReportT, UIUXAnalysisT, UIUXSectionScoreT,
} from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

const DISCLAIMER = 'Analysis is based on a static capture. Animations, hover states, and interactive elements are out of scope.';
const PRIORITY_RANK: Record<FindingT['priority'], number> = { critical: 0, important: 1, improvement: 2 };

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

export function deriveOverall(content: ContentAnalysisT, uiux: UIUXAnalysisT) {
  const content_score = content.overall_content_score;
  const uiux_score = uiux.overall_uiux_score;
  const general_score = Math.round((content_score + uiux_score) / 2);
  const combined: FindingT[] = [...content.findings, ...uiux.findings];
  const top_findings = combined
    .slice()
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 5);
  return { general_score, content_score, uiux_score, top_findings };
}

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

export function buildReport(input: BuildReportInput): ReportT {
  return {
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    metadata: input.metadata,
    calibration: input.calibration,
    technical_metrics: input.technical_metrics,
    overall: deriveOverall(input.content, input.uiux),
    sections: mergeSections(input.content.sections, input.uiux.sections),
    disclaimer: DISCLAIMER,
  };
}
```

- [ ] **Step 4: Run tests, confirm pass**

- [ ] **Step 5: Commit**

```bash
git add lib/pipeline/report.ts lib/pipeline/report.test.ts
git commit -m "feat: add section merge and report builder"
```

---

### Task 5.5: Analyze CLI script and manual validation

**Files:**
- Create: `scripts/analyze.ts`

- [ ] **Step 1: Implement script**

```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JobStore } from '@/lib/storage/job-store';
import { runContent, runUIUX, runIdentity } from '@/lib/pipeline/analyze';
import { buildReport } from '@/lib/pipeline/report';
import { parsePage } from '@/lib/pipeline/parse';
import type { ScrapedPage } from '@/lib/pipeline/scrape';

async function main() {
  const jobId = process.argv[2];
  if (!jobId) {
    console.error('Usage: pnpm tsx scripts/analyze.ts <job_id>');
    process.exit(1);
  }
  const dir = path.join(process.cwd(), 'data', 'jobs', jobId);
  const rawHtml = await fs.readFile(path.join(dir, '01-scrape', 'raw.html'), 'utf-8');
  const screenshot = await fs.readFile(path.join(dir, '01-scrape', 'screenshot.png'));
  const meta = JSON.parse(await fs.readFile(path.join(dir, '01-scrape', 'metadata.json'), 'utf-8'));
  const { strippedHtml, metrics } = parsePage(rawHtml);
  await fs.writeFile(path.join(dir, '02-parse', 'metrics.json'), JSON.stringify(metrics, null, 2));

  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    rawHtml,
    metadata: {
      title: meta.title ?? '',
      description: meta.description ?? null,
      ogDescription: meta.ogDescription ?? null,
      sourceUrl: meta.sourceUrl ?? '',
    },
  };

  const storeMeta = JSON.parse(await fs.readFile(path.join(dir, 'meta.json'), 'utf-8'));
  const store = Object.assign(Object.create(JobStore.prototype), { jobId, rootDir: dir, url: storeMeta.url }) as JobStore;

  console.log('Prompt 1 (identity)...');
  const t1 = Date.now();
  const calibration = await runIdentity(scraped, metrics, strippedHtml, store);
  console.log(`  done ${Date.now() - t1}ms`);

  console.log('Prompts 2 & 3 in parallel (content + uiux)...');
  const t23 = Date.now();
  const [content, uiux] = await Promise.all([
    runContent(scraped, metrics, calibration, strippedHtml, store),
    runUIUX(scraped, calibration, store),
  ]);
  console.log(`  done ${Date.now() - t23}ms`);

  const report = buildReport({
    jobId,
    url: scraped.metadata.sourceUrl,
    screenshotUrl: meta.screenshotUrl ?? '',
    metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
    calibration,
    technical_metrics: metrics,
    content,
    uiux,
  });
  await store.writeReport(report);
  console.log('\nReport written. Top findings:');
  for (const f of report.overall.top_findings) {
    console.log(`  [${f.priority}] ${f.text}`);
  }
  console.log(`\nScores: overall ${report.overall.general_score}/10  content ${report.overall.content_score}/10  uiux ${report.overall.uiux_score}/10`);
  console.log(`Sections: ${report.sections.length} detected`);
}

main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Manual validation**

```bash
pnpm tsx scripts/analyze.ts <stripe-job-id>
```

Check:
- Section names should be the same vocabulary across both prompts (high match rate, few `uiux: null`)
- Animation awareness: test a carousel-heavy page (e.g. nytimes.com or a marketing site with hero animations) — `negatives` should not say "cards are cut off" or similar
- Scores all integers 1–10, reasonings present

Repeat for at least 3 sites.

- [ ] **Step 3: Iterate prompts if necessary; commit script**

```bash
git add scripts/analyze.ts
git commit -m "feat: add analyze CLI running full pipeline"
```

---

## Phase 6 — Orchestrator + API route

### Task 6.1: SSE encode/parse helpers

**Files:**
- Create: `lib/sse.ts`, `lib/sse.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { encodeSseEvent, parseSseBuffer } from './sse';

describe('encodeSseEvent', () => {
  it('formats event and data lines', () => {
    const out = encodeSseEvent({ event: 'step', data: { step: 'scrape', status: 'started' } });
    expect(out).toBe('event: step\ndata: {"step":"scrape","status":"started"}\n\n');
  });
});

describe('parseSseBuffer', () => {
  it('parses a single complete event', () => {
    const { events, remaining } = parseSseBuffer('event: step\ndata: {"step":"scrape","status":"done"}\n\n');
    expect(events).toEqual([{ event: 'step', data: { step: 'scrape', status: 'done' } }]);
    expect(remaining).toBe('');
  });

  it('keeps partial trailing event in remaining buffer', () => {
    const { events, remaining } = parseSseBuffer('event: step\ndata: {"step":"scrape","status":"done"}\n\nevent: step\ndata: {"step":"p');
    expect(events.length).toBe(1);
    expect(remaining).toContain('event: step\ndata: {"step":"p');
  });

  it('parses multiple events in one buffer', () => {
    const buf = 'event: a\ndata: {"x":1}\n\nevent: b\ndata: {"y":2}\n\n';
    const { events, remaining } = parseSseBuffer(buf);
    expect(events.length).toBe(2);
    expect(remaining).toBe('');
  });
});
```

- [ ] **Step 2: Run, confirm failure**

- [ ] **Step 3: Implement `lib/sse.ts`**

```ts
export interface SseEvent { event: string; data: unknown; }

export function encodeSseEvent(ev: SseEvent): string {
  return `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
}

export function parseSseBuffer(buffer: string): { events: SseEvent[]; remaining: string } {
  const events: SseEvent[] = [];
  const parts = buffer.split('\n\n');
  const remaining = parts.pop() ?? '';
  for (const block of parts) {
    if (!block.trim()) continue;
    const lines = block.split('\n');
    let event = 'message';
    let dataStr = '';
    for (const line of lines) {
      if (line.startsWith('event: ')) event = line.slice(7).trim();
      else if (line.startsWith('data: ')) dataStr += line.slice(6);
    }
    if (!dataStr) continue;
    try {
      const data = JSON.parse(dataStr);
      events.push({ event, data });
    } catch {
      // Drop malformed frames silently; partial frames should not appear here.
    }
  }
  return { events, remaining };
}

export function encodeSseBytes(ev: SseEvent): Uint8Array {
  return new TextEncoder().encode(encodeSseEvent(ev));
}
```

- [ ] **Step 4: Run tests, confirm pass**

- [ ] **Step 5: Commit**

```bash
git add lib/sse.ts lib/sse.test.ts
git commit -m "feat: add sse encode/parse helpers"
```

---

### Task 6.2: Orchestrator generator

**Files:**
- Create: `lib/pipeline/orchestrator.ts`

- [ ] **Step 1: Implement**

```ts
import { JobStore } from '@/lib/storage/job-store';
import { scrape, type ScrapedPage } from './scrape';
import { parsePage } from './parse';
import { runIdentity, runContent, runUIUX } from './analyze';
import { buildReport } from './report';
import { validateAndNormalizeUrl } from './url';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import type { SseEvent } from '@/lib/sse';

const PIPELINE_TIMEOUT_MS = 120_000;

export async function* runPipeline(rawUrl: string): AsyncGenerator<SseEvent> {
  let url: string;
  try {
    url = validateAndNormalizeUrl(rawUrl);
  } catch (e) {
    const err = e as PipelineError;
    yield { event: 'error', data: { step: undefined, code: err.code, message: err.userMessage, retryable: false } };
    return;
  }

  const store = await JobStore.init(url);
  yield { event: 'job_started', data: { jobId: store.jobId, url } };

  const aborter = new AbortController();
  const timeoutId = setTimeout(() => aborter.abort(), PIPELINE_TIMEOUT_MS);

  let scraped: ScrapedPage | undefined;
  let strippedHtml = '';
  let metrics: any;

  try {
    // 1. Scrape
    yield { event: 'step', data: { step: 'scrape' satisfies StepName, status: 'started' } };
    let t = Date.now();
    scraped = await scrape(url, aborter.signal);
    const parsed = parsePage(scraped.rawHtml);
    strippedHtml = parsed.strippedHtml;
    metrics = parsed.metrics;
    await store.writeScrape(scraped, strippedHtml);
    yield {
      event: 'step',
      data: {
        step: 'scrape',
        status: 'done',
        durationMs: Date.now() - t,
        preview: { screenshotUrl: scraped.screenshotUrl, metadataTitle: scraped.metadata.title },
      },
    };

    // 2. Parse (synchronous post-scrape; emit step events anyway for UI)
    yield { event: 'step', data: { step: 'parse', status: 'started' } };
    t = Date.now();
    await store.writeMetrics(metrics);
    yield { event: 'step', data: { step: 'parse', status: 'done', durationMs: Date.now() - t } };

    // 3. Identity (Prompt 1)
    yield { event: 'step', data: { step: 'identity', status: 'started' } };
    t = Date.now();
    const calibration = await runIdentity(scraped, metrics, strippedHtml, store, aborter.signal);
    yield { event: 'step', data: { step: 'identity', status: 'done', durationMs: Date.now() - t, result: calibration } };

    // 4. Content + UI/UX in parallel
    yield { event: 'step', data: { step: 'content', status: 'started' } };
    yield { event: 'step', data: { step: 'uiux', status: 'started' } };
    const contentStart = Date.now();
    const uiuxStart = Date.now();
    const results = await Promise.allSettled([
      runContent(scraped, metrics, calibration, strippedHtml, store, aborter.signal),
      runUIUX(scraped, calibration, store, aborter.signal),
    ]);
    if (results[0].status === 'rejected') throw results[0].reason;
    if (results[1].status === 'rejected') throw results[1].reason;
    const content = results[0].value;
    const uiux = results[1].value;
    yield { event: 'step', data: { step: 'content', status: 'done', durationMs: Date.now() - contentStart, result: content } };
    yield { event: 'step', data: { step: 'uiux', status: 'done', durationMs: Date.now() - uiuxStart, result: uiux } };

    // 5. Build report
    const report = buildReport({
      jobId: store.jobId,
      url,
      screenshotUrl: scraped.screenshotUrl,
      metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
      calibration,
      technical_metrics: metrics,
      content,
      uiux,
    });
    await store.writeReport(report);
    await store.finalize('success');
    yield { event: 'complete', data: { report } };
  } catch (e) {
    const err = e instanceof PipelineError ? e
      : new PipelineError(ErrorCode.UNKNOWN, USER_MESSAGES[ErrorCode.UNKNOWN], undefined, false, e);
    console.error(`[${store.jobId}] Pipeline failed:`, err.code, err.cause);
    await store.finalize('error', err);
    yield { event: 'error', data: { step: err.step, code: err.code, message: err.userMessage, retryable: err.retryable } };
  } finally {
    clearTimeout(timeoutId);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/pipeline/orchestrator.ts
git commit -m "feat: add pipeline orchestrator with sse event stream"
```

---

### Task 6.3: API route

**Files:**
- Create: `app/api/analyze/route.ts`

- [ ] **Step 1: Implement**

```ts
import { runPipeline } from '@/lib/pipeline/orchestrator';
import { encodeSseBytes } from '@/lib/sse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

interface Body { url?: string; }

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 });
  }
  const url = body.url;
  if (!url || typeof url !== 'string') {
    return new Response(JSON.stringify({ error: 'Missing url' }), { status: 400 });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of runPipeline(url)) {
          controller.enqueue(encodeSseBytes(event));
        }
      } catch (e) {
        console.error('Stream error:', e);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
```

- [ ] **Step 2: Verify with curl**

```bash
pnpm dev
# in a separate terminal:
curl -N -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"url":"stripe.com"}'
```

Expected: SSE events stream in over ~30-60 seconds, ending with `event: complete`. If pipeline fails, an `event: error` line appears.

- [ ] **Step 3: Commit**

```bash
git add app/api/analyze/route.ts
git commit -m "feat: wire post /api/analyze sse endpoint"
```

---

## Phase 7 — UI: input + progress

### Task 7.1: Client SSE consumer

**Files:**
- Create: `lib/client/analyze-client.ts`

- [ ] **Step 1: Implement**

```ts
import { parseSseBuffer, type SseEvent } from '@/lib/sse';

export interface AnalyzeOptions {
  onEvent: (ev: SseEvent) => void;
  signal?: AbortSignal;
}

export async function streamAnalyze(url: string, opts: AnalyzeOptions): Promise<void> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Request failed: ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, remaining } = parseSseBuffer(buffer);
    buffer = remaining;
    for (const ev of events) opts.onEvent(ev);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/client/analyze-client.ts
git commit -m "feat: add client-side sse streaming consumer"
```

---

### Task 7.2: State machine reducer

**Files:**
- Create: `lib/client/state.ts`

- [ ] **Step 1: Implement**

```ts
import type { ReportT, CalibrationT, ContentAnalysisT, UIUXAnalysisT } from '@/lib/schemas/report';
import type { StepName } from '@/lib/errors';

export type StepStatus = 'pending' | 'started' | 'done';
export type StepState = { status: StepStatus; durationMs?: number };
export type Steps = Record<StepName, StepState>;

export const INITIAL_STEPS: Steps = {
  scrape:   { status: 'pending' },
  parse:    { status: 'pending' },
  identity: { status: 'pending' },
  content:  { status: 'pending' },
  uiux:     { status: 'pending' },
};

export type AnalysisState =
  | { status: 'idle' }
  | { status: 'analyzing'; jobId?: string; url: string; steps: Steps;
      partial: { calibration?: CalibrationT; content?: ContentAnalysisT;
                 uiux?: UIUXAnalysisT; screenshotUrl?: string; title?: string } }
  | { status: 'complete'; report: ReportT }
  | { status: 'error'; code: string; message: string; step?: StepName; retryable: boolean; url: string };

export type Action =
  | { type: 'submit'; url: string }
  | { type: 'job_started'; jobId: string; url: string }
  | { type: 'step_started'; step: StepName }
  | { type: 'step_done'; step: StepName; durationMs?: number; result?: any; preview?: any }
  | { type: 'complete'; report: ReportT }
  | { type: 'error'; code: string; message: string; step?: StepName; retryable?: boolean }
  | { type: 'reset' };

export function reducer(state: AnalysisState, action: Action): AnalysisState {
  switch (action.type) {
    case 'submit':
      return { status: 'analyzing', url: action.url, steps: { ...INITIAL_STEPS }, partial: {} };
    case 'job_started':
      if (state.status !== 'analyzing') return state;
      return { ...state, jobId: action.jobId };
    case 'step_started':
      if (state.status !== 'analyzing') return state;
      return { ...state, steps: { ...state.steps, [action.step]: { status: 'started' } } };
    case 'step_done': {
      if (state.status !== 'analyzing') return state;
      const nextSteps = { ...state.steps, [action.step]: { status: 'done', durationMs: action.durationMs } };
      const nextPartial = { ...state.partial };
      if (action.step === 'scrape' && action.preview) {
        nextPartial.screenshotUrl = action.preview.screenshotUrl;
        nextPartial.title = action.preview.metadataTitle;
      }
      if (action.step === 'identity' && action.result) nextPartial.calibration = action.result;
      if (action.step === 'content' && action.result) nextPartial.content = action.result;
      if (action.step === 'uiux' && action.result) nextPartial.uiux = action.result;
      return { ...state, steps: nextSteps, partial: nextPartial };
    }
    case 'complete':
      return { status: 'complete', report: action.report };
    case 'error':
      return {
        status: 'error',
        code: action.code,
        message: action.message,
        step: action.step,
        retryable: action.retryable ?? false,
        url: state.status === 'analyzing' ? state.url : '',
      };
    case 'reset':
      return { status: 'idle' };
    default:
      return state;
  }
}

export function sseEventToAction(ev: { event: string; data: any }): Action | null {
  switch (ev.event) {
    case 'job_started': return { type: 'job_started', jobId: ev.data.jobId, url: ev.data.url };
    case 'step':
      if (ev.data.status === 'started') return { type: 'step_started', step: ev.data.step };
      if (ev.data.status === 'done')    return { type: 'step_done', step: ev.data.step, durationMs: ev.data.durationMs, result: ev.data.result, preview: ev.data.preview };
      return null;
    case 'complete': return { type: 'complete', report: ev.data.report };
    case 'error':    return { type: 'error', code: ev.data.code, message: ev.data.message, step: ev.data.step, retryable: ev.data.retryable };
    default: return null;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/client/state.ts
git commit -m "feat: add client state machine for analysis flow"
```

---

### Task 7.3: URL input form

**Files:**
- Create: `components/url-input.tsx`

- [ ] **Step 1: Implement**

```tsx
'use client';

import { useState, type FormEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface Props { onSubmit: (url: string) => void; disabled?: boolean; }

const PLACEHOLDERS = ['e.g. stripe.com', 'e.g. linear.app', 'e.g. vercel.com'];

export function UrlInputForm({ onSubmit, disabled }: Props) {
  const [value, setValue] = useState('');
  const placeholder = PLACEHOLDERS[Math.floor(Date.now() / 5000) % PLACEHOLDERS.length];

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    onSubmit(value.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-2xl flex-col gap-3 sm:flex-row">
      <Input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="text-base"
        autoFocus
      />
      <Button type="submit" disabled={disabled || !value.trim()} size="lg">
        Analyze
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/url-input.tsx
git commit -m "feat: add url input form component"
```

---

### Task 7.4: Pipeline progress component

**Files:**
- Create: `components/pipeline-progress.tsx`

- [ ] **Step 1: Implement**

```tsx
'use client';

import type { Steps, StepStatus } from '@/lib/client/state';
import type { StepName } from '@/lib/errors';
import { CheckCircle2, Loader2, Circle } from 'lucide-react';

const STEP_LABELS: Record<StepName, string> = {
  scrape:   'Scraping the page',
  parse:    'Extracting structure',
  identity: 'Identifying site type',
  content:  'Analyzing content & flow',
  uiux:     'Evaluating visual design',
};

const ORDER: StepName[] = ['scrape', 'parse', 'identity', 'content', 'uiux'];

function StepIcon({ status }: { status: StepStatus }) {
  if (status === 'done') return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
  if (status === 'started') return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
  return <Circle className="h-5 w-5 text-neutral-300" />;
}

export function PipelineProgress({ steps }: { steps: Steps }) {
  return (
    <div className="flex flex-col gap-3">
      {ORDER.map((name) => {
        const state = steps[name];
        return (
          <div key={name} className="flex items-center gap-3">
            <StepIcon status={state.status} />
            <span className={state.status === 'pending' ? 'text-neutral-400' : 'text-neutral-900'}>
              {STEP_LABELS[name]}
            </span>
            {state.durationMs && (
              <span className="text-xs text-neutral-400">{(state.durationMs / 1000).toFixed(1)}s</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Install `lucide-react`**

```bash
pnpm add lucide-react
```

- [ ] **Step 3: Commit**

```bash
git add components/pipeline-progress.tsx package.json pnpm-lock.yaml
git commit -m "feat: add pipeline progress component"
```

---

### Task 7.5: Screenshot preview

**Files:**
- Create: `components/screenshot-preview.tsx`

- [ ] **Step 1: Implement**

```tsx
'use client';

interface Props { url?: string; title?: string; }

export function ScreenshotPreview({ url, title }: Props) {
  if (!url) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-neutral-200 shadow-sm">
      {title && (
        <div className="border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">{title}</div>
      )}
      <img src={url} alt="Page screenshot" className="block max-h-96 w-full object-cover object-top" />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/screenshot-preview.tsx
git commit -m "feat: add screenshot preview component"
```

---

### Task 7.6: Wire up the page

**Files:**
- Modify: `app/page.tsx`
- Modify: `app/globals.css` (optional minor tweaks)

- [ ] **Step 1: Replace `app/page.tsx`**

```tsx
'use client';

import { useReducer } from 'react';
import { reducer, sseEventToAction, type AnalysisState } from '@/lib/client/state';
import { streamAnalyze } from '@/lib/client/analyze-client';
import { UrlInputForm } from '@/components/url-input';
import { PipelineProgress } from '@/components/pipeline-progress';
import { ScreenshotPreview } from '@/components/screenshot-preview';

const INITIAL: AnalysisState = { status: 'idle' };

export default function HomePage() {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  async function analyze(url: string) {
    dispatch({ type: 'submit', url });
    try {
      await streamAnalyze(url, {
        onEvent: (ev) => {
          const action = sseEventToAction(ev);
          if (action) dispatch(action);
        },
      });
    } catch (e) {
      console.error(e);
      dispatch({ type: 'error', code: 'UNKNOWN', message: 'Network error. Please try again.', retryable: true });
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-8 px-6 py-16">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Hawke</h1>
        <p className="text-sm text-neutral-500">Landing page quality analysis</p>
      </header>

      {state.status === 'idle' && (
        <UrlInputForm onSubmit={analyze} />
      )}

      {state.status === 'analyzing' && (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-neutral-500">Analyzing <code className="rounded bg-neutral-100 px-1 py-0.5">{state.url}</code></p>
          <PipelineProgress steps={state.steps} />
          <ScreenshotPreview url={state.partial.screenshotUrl} title={state.partial.title} />
        </div>
      )}

      {state.status === 'complete' && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-neutral-500">Report ready for {state.report.url}</p>
          <pre className="overflow-auto rounded bg-neutral-900 p-4 text-xs text-neutral-100">
            {JSON.stringify(state.report, null, 2)}
          </pre>
          <button
            onClick={() => dispatch({ type: 'reset' })}
            className="self-start rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
          >
            Analyze another page
          </button>
        </div>
      )}

      {state.status === 'error' && (
        <div className="flex flex-col gap-3 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <strong>{state.code}</strong>
          <span>{state.message}</span>
          <button
            onClick={() => dispatch({ type: 'reset' })}
            className="self-start rounded border border-red-300 bg-white px-3 py-1.5 hover:bg-red-50"
          >
            Try another URL
          </button>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 2: Manual browser test**

```bash
pnpm dev
# open http://localhost:3000
# submit a URL (e.g. stripe.com)
```

Expected: step rows tick from `Circle` to `Loader` to `CheckCircle`; screenshot appears after Scrape; `complete` shows a raw JSON dump of the report (we'll prettify in Phase 8).

- [ ] **Step 3: Commit**

```bash
git add app/page.tsx
git commit -m "feat: wire url input, progress, and raw report on home page"
```

---

## Phase 8 — UI: full report view

### Task 8.1: ScoreBadge component

**Files:**
- Create: `components/score-badge.tsx`

- [ ] **Step 1: Implement**

```tsx
import { clsx } from 'clsx';

interface Props {
  value: number | null;
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

function colorClass(value: number | null): string {
  if (value == null) return 'border-neutral-200 text-neutral-400';
  if (value >= 9) return 'border-emerald-500 text-emerald-700 bg-emerald-50';
  if (value >= 7) return 'border-green-500 text-green-700 bg-green-50';
  if (value >= 5) return 'border-amber-500 text-amber-700 bg-amber-50';
  if (value >= 3) return 'border-orange-500 text-orange-700 bg-orange-50';
  return 'border-red-500 text-red-700 bg-red-50';
}

const SIZE_CLASS = {
  sm: { ring: 'h-8 w-8 text-sm', label: 'text-xs', subtext: 'text-[10px]' },
  md: { ring: 'h-12 w-12 text-base', label: 'text-xs', subtext: 'text-[10px]' },
  lg: { ring: 'h-16 w-16 text-2xl', label: 'text-sm', subtext: 'text-xs' },
  xl: { ring: 'h-24 w-24 text-4xl', label: 'text-sm', subtext: 'text-xs' },
};

export function ScoreBadge({ value, label, size = 'md' }: Props) {
  const sz = SIZE_CLASS[size];
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={clsx(
          'flex items-center justify-center rounded-full border-2 font-semibold tabular-nums',
          sz.ring,
          colorClass(value),
        )}
      >
        {value ?? '–'}
      </div>
      {label && <div className={clsx('text-neutral-600', sz.label)}>{label}</div>}
      {value != null && <div className={clsx('text-neutral-400', sz.subtext)}>/10</div>}
    </div>
  );
}
```

- [ ] **Step 2: Install `clsx`**

```bash
pnpm add clsx
```

- [ ] **Step 3: Commit**

```bash
git add components/score-badge.tsx package.json pnpm-lock.yaml
git commit -m "feat: add ScoreBadge with severity-based color rings"
```

---

### Task 8.2: Findings component

**Files:**
- Create: `components/findings.tsx`

- [ ] **Step 1: Implement**

```tsx
import type { FindingT } from '@/lib/schemas/report';
import { Badge } from '@/components/ui/badge';

const VARIANT: Record<FindingT['priority'], string> = {
  critical:   'bg-red-100 text-red-800 border-red-200',
  important:  'bg-amber-100 text-amber-800 border-amber-200',
  improvement:'bg-blue-50 text-blue-700 border-blue-200',
};

export function Findings({ items }: { items: FindingT[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((f, i) => (
        <li key={i} className="flex items-start gap-3 text-sm">
          <Badge className={VARIANT[f.priority]}>{f.priority}</Badge>
          <span>{f.text}</span>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/findings.tsx
git commit -m "feat: add Findings list with priority-styled badges"
```

---

### Task 8.3: Overall card

**Files:**
- Create: `components/report/overall-card.tsx`

- [ ] **Step 1: Implement**

```tsx
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ScoreBadge } from '@/components/score-badge';
import { Findings } from '@/components/findings';
import type { ReportT } from '@/lib/schemas/report';

export function OverallCard({ report }: { report: ReportT }) {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center gap-8">
        <ScoreBadge value={report.overall.general_score} label="Overall" size="xl" />
        <Separator orientation="vertical" className="hidden h-20 md:block" />
        <div className="flex gap-6">
          <ScoreBadge value={report.overall.content_score} label="Content" size="lg" />
          <ScoreBadge value={report.overall.uiux_score} label="UI/UX" size="lg" />
        </div>
      </div>
      <Separator className="my-5" />
      <h3 className="mb-3 text-sm font-medium text-neutral-700">Top findings</h3>
      <Findings items={report.overall.top_findings} />
    </Card>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/report/overall-card.tsx
git commit -m "feat: add OverallCard with scores and top findings"
```

---

### Task 8.4: Report header

**Files:**
- Create: `components/report/report-header.tsx`

- [ ] **Step 1: Implement**

```tsx
import type { ReportT } from '@/lib/schemas/report';
import { Badge } from '@/components/ui/badge';

export function ReportHeader({ report }: { report: ReportT }) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">{report.metadata.title || report.url}</h2>
        <Badge variant="secondary">{report.calibration.site_type}</Badge>
      </div>
      <a href={report.url} target="_blank" rel="noreferrer" className="text-sm text-blue-600 hover:underline">
        {report.url}
      </a>
      {report.screenshotUrl && (
        <img
          src={report.screenshotUrl}
          alt={report.metadata.title}
          className="mt-3 max-h-56 w-full rounded-lg border border-neutral-200 object-cover object-top"
        />
      )}
      <p className="text-xs text-neutral-400">Job: {report.jobId}</p>
    </header>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/report/report-header.tsx
git commit -m "feat: add ReportHeader with site type and screenshot"
```

---

### Task 8.5: Calibration card (collapsible)

**Files:**
- Create: `components/report/calibration-card.tsx`

- [ ] **Step 1: Implement**

```tsx
'use client';

import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import type { CalibrationT } from '@/lib/schemas/report';

export function CalibrationCard({ calibration }: { calibration: CalibrationT }) {
  return (
    <Card className="p-4">
      <Collapsible>
        <CollapsibleTrigger className="flex w-full items-center justify-between text-left">
          <div>
            <h3 className="text-sm font-medium">Page calibration</h3>
            <p className="text-xs text-neutral-500">{calibration.site_type} • confidence {(calibration.confidence_score * 100).toFixed(0)}%</p>
          </div>
          <ChevronDown className="h-4 w-4 text-neutral-400 transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-4 space-y-3 text-sm">
          <div>
            <div className="text-xs font-medium text-neutral-500">Target audience</div>
            <div>{calibration.target_audience}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-neutral-500">Conversion goal</div>
            <div>{calibration.conversion_goal}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-neutral-500">Expected patterns</div>
            <ul className="list-inside list-disc">
              {calibration.expected_patterns.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </div>
          <div>
            <div className="text-xs font-medium text-neutral-500">Expected sections</div>
            <div className="text-xs text-neutral-700">{calibration.expected_sections.join(' → ')}</div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/report/calibration-card.tsx
git commit -m "feat: add collapsible CalibrationCard"
```

---

### Task 8.6: Dimensions grid

**Files:**
- Create: `components/report/dimensions-grid.tsx`

- [ ] **Step 1: Implement**

```tsx
import { Card } from '@/components/ui/card';
import { ScoreBadge } from '@/components/score-badge';
import type { ReportT } from '@/lib/schemas/report';

function DimensionCard({ title, score, reasoning, recommendations }: {
  title: string; score: number; reasoning: string; recommendations: string[];
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start gap-4">
        <ScoreBadge value={score} size="md" />
        <div className="flex-1">
          <h4 className="text-sm font-semibold">{title}</h4>
          <p className="mt-1 text-sm text-neutral-600">{reasoning}</p>
          {recommendations.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-xs text-neutral-500">
              {recommendations.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

export function DimensionsGrid({ report }: { report: ReportT }) {
  // Content dimensions come from the source content analysis indirectly: we lift the items
  // from where the orchestrator made them available. For now we expose them via the report's
  // calibration adjacent structure — but the spec requires content dims separately, so we
  // surface them from the inputs the report builder received. Since Report doesn't carry
  // those dims explicitly today, we infer them from the merged report by reusing the
  // overall.{content,uiux}_score numbers + per-section. If finer dims are needed in the UI,
  // a future task can extend Report. For MVP we render the 5 UI/UX dims (which Report
  // doesn't include either yet) only when expanded into the report struct.
  // -> See Task 8.6.1 below for the schema extension that exposes them.
  return null;
}

export { DimensionCard };
```

> Note: the current `Report` schema (Task 4.1) does not surface the per-dimension scores explicitly. Task 8.6.1 below extends the report builder to attach them so the grid can render.

- [ ] **Step 2: Commit (placeholder)**

```bash
git add components/report/dimensions-grid.tsx
git commit -m "feat(wip): scaffold DimensionsGrid placeholder"
```

---

### Task 8.6.1: Surface dimension scores on Report

**Files:**
- Modify: `lib/schemas/report.ts`, `lib/pipeline/report.ts`, `components/report/dimensions-grid.tsx`

- [ ] **Step 1: Extend the Report schema**

In `lib/schemas/report.ts`, add a `dimensions` field to the `Report` object:

```ts
export const Report = z.object({
  // ... existing fields ...
  overall: z.object({
    general_score: z.number().int().min(1).max(10),
    content_score: z.number().int().min(1).max(10),
    uiux_score: z.number().int().min(1).max(10),
    top_findings: z.array(Finding),
  }),
  dimensions: z.object({
    funnel_logic: ScoredItem,
    message_hierarchy: ScoredItem,
    content_completeness: ScoredItem,
    visual_hierarchy: ScoredItem,
    cta_clarity: ScoredItem,
    whitespace: ScoredItem,
    visual_consistency: ScoredItem,
    navigation: ScoredItem,
  }),
  sections: z.array(MergedSection),
  disclaimer: z.string(),
});
```

- [ ] **Step 2: Populate dimensions in `buildReport`**

Update `lib/pipeline/report.ts`:

```ts
export function buildReport(input: BuildReportInput): ReportT {
  return {
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    metadata: input.metadata,
    calibration: input.calibration,
    technical_metrics: input.technical_metrics,
    overall: deriveOverall(input.content, input.uiux),
    dimensions: {
      funnel_logic: input.content.funnel_logic,
      message_hierarchy: input.content.message_hierarchy,
      content_completeness: input.content.content_completeness,
      visual_hierarchy: input.uiux.visual_hierarchy,
      cta_clarity: input.uiux.cta_clarity,
      whitespace: input.uiux.whitespace,
      visual_consistency: input.uiux.visual_consistency,
      navigation: input.uiux.navigation,
    },
    sections: mergeSections(input.content.sections, input.uiux.sections),
    disclaimer: DISCLAIMER,
  };
}
```

Update the existing test in `lib/pipeline/report.test.ts` to assert one of the dimension entries:

```ts
expect(report.dimensions.cta_clarity.score).toBe(6);
```

- [ ] **Step 3: Replace DimensionsGrid with the working version**

```tsx
import { Card } from '@/components/ui/card';
import { ScoreBadge } from '@/components/score-badge';
import type { ReportT } from '@/lib/schemas/report';

function DimensionCard({ title, score, reasoning, recommendations }: {
  title: string; score: number; reasoning: string; recommendations: string[];
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start gap-4">
        <ScoreBadge value={score} size="md" />
        <div className="flex-1">
          <h4 className="text-sm font-semibold">{title}</h4>
          <p className="mt-1 text-sm text-neutral-600">{reasoning}</p>
          {recommendations.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-xs text-neutral-500">
              {recommendations.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

const TITLES: Record<string, string> = {
  funnel_logic:         'Funnel logic',
  message_hierarchy:    'Message hierarchy',
  content_completeness: 'Content completeness',
  visual_hierarchy:     'Visual hierarchy',
  cta_clarity:          'CTA clarity',
  whitespace:           'Whitespace',
  visual_consistency:   'Visual consistency',
  navigation:           'Navigation',
};

export function DimensionsGrid({ report }: { report: ReportT }) {
  const entries = Object.entries(report.dimensions) as [keyof ReportT['dimensions'], any][];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2">
      {entries.map(([key, item]) => (
        <DimensionCard
          key={key}
          title={TITLES[key]}
          score={item.score}
          reasoning={item.reasoning}
          recommendations={item.recommendations}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Run all tests**

```bash
pnpm test
```

Expected: PASS for everything including the updated report test.

- [ ] **Step 5: Commit**

```bash
git add lib/schemas/report.ts lib/pipeline/report.ts lib/pipeline/report.test.ts components/report/dimensions-grid.tsx
git commit -m "feat: surface 8 dimension scores on Report and render grid"
```

---

### Task 8.7: Section card

**Files:**
- Create: `components/report/section-card.tsx`

- [ ] **Step 1: Implement**

```tsx
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScoreBadge } from '@/components/score-badge';
import type { MergedSectionT } from '@/lib/schemas/report';

function ScoredBody({ score, reasoning, recommendations }: { score: number; reasoning: string; recommendations: string[] }) {
  return (
    <div className="space-y-2 text-sm">
      <p>{reasoning}</p>
      {recommendations.length > 0 && (
        <ul className="list-inside list-disc text-neutral-600">
          {recommendations.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      )}
    </div>
  );
}

export function SectionCard({ section }: { section: MergedSectionT }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-4">
        <ScoreBadge value={section.content.score} size="md" label="Content" />
        <ScoreBadge value={section.uiux?.score ?? null} size="md" label="UI/UX" />
        <div>
          <h4 className="text-base font-semibold">{section.name}</h4>
          <p className="text-xs text-neutral-500">{section.role}</p>
        </div>
      </div>

      <Tabs defaultValue="content">
        <TabsList>
          <TabsTrigger value="content">Content</TabsTrigger>
          {section.uiux && <TabsTrigger value="uiux">UI/UX</TabsTrigger>}
          <TabsTrigger value="notes">Notes</TabsTrigger>
        </TabsList>
        <TabsContent value="content">
          <ScoredBody {...section.content} />
        </TabsContent>
        {section.uiux && (
          <TabsContent value="uiux">
            <ScoredBody {...section.uiux} />
          </TabsContent>
        )}
        <TabsContent value="notes">
          <div className="space-y-3 text-sm">
            {section.positives.length > 0 && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">+ Positives</div>
                <ul className="list-inside list-disc text-neutral-700">{section.positives.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
            {section.negatives.length > 0 && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-red-700">− Negatives</div>
                <ul className="list-inside list-disc text-neutral-700">{section.negatives.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
            {section.suggestions.length > 0 && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-blue-700">→ Suggestions</div>
                <ul className="list-inside list-disc text-neutral-700">{section.suggestions.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/report/section-card.tsx
git commit -m "feat: add SectionCard with tabs for content/uiux/notes"
```

---

### Task 8.8: Technical metrics panel and disclaimer

**Files:**
- Create: `components/report/technical-metrics-panel.tsx`, `components/report/disclaimer.tsx`

- [ ] **Step 1: Implement `disclaimer.tsx`**

```tsx
export function Disclaimer({ text }: { text: string }) {
  return (
    <p className="text-xs italic text-neutral-500">{text}</p>
  );
}
```

- [ ] **Step 2: Implement `technical-metrics-panel.tsx`**

```tsx
'use client';

import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export function TechnicalMetricsPanel({ metrics }: { metrics: TechnicalMetrics }) {
  return (
    <Card className="p-4">
      <Collapsible>
        <CollapsibleTrigger className="flex w-full items-center justify-between text-left">
          <div>
            <h3 className="text-sm font-medium">Technical metrics</h3>
            <p className="text-xs text-neutral-500">Heading H1 ×{metrics.heading_hierarchy.h1_count}, {metrics.fonts.families.length} fonts, {metrics.palette.count} color clusters, {metrics.buttons.variants} button variants</p>
          </div>
          <ChevronDown className="h-4 w-4 text-neutral-400" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-4">
          <pre className="overflow-auto rounded bg-neutral-50 p-3 text-xs text-neutral-700">{JSON.stringify(metrics, null, 2)}</pre>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add components/report/technical-metrics-panel.tsx components/report/disclaimer.tsx
git commit -m "feat: add TechnicalMetricsPanel and Disclaimer"
```

---

### Task 8.9: Assemble ReportView and wire into page

**Files:**
- Create: `components/report/report-view.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Implement `report-view.tsx`**

```tsx
import type { ReportT } from '@/lib/schemas/report';
import { ReportHeader } from './report-header';
import { OverallCard } from './overall-card';
import { CalibrationCard } from './calibration-card';
import { DimensionsGrid } from './dimensions-grid';
import { SectionCard } from './section-card';
import { TechnicalMetricsPanel } from './technical-metrics-panel';
import { Disclaimer } from './disclaimer';

export function ReportView({ report }: { report: ReportT }) {
  return (
    <div className="flex flex-col gap-6">
      <ReportHeader report={report} />
      <OverallCard report={report} />
      <CalibrationCard calibration={report.calibration} />
      <section>
        <h3 className="mb-3 text-sm font-medium uppercase tracking-wide text-neutral-500">Dimensions</h3>
        <DimensionsGrid report={report} />
      </section>
      <section>
        <h3 className="mb-3 text-sm font-medium uppercase tracking-wide text-neutral-500">Sections</h3>
        <div className="flex flex-col gap-3">
          {report.sections.map((s, i) => <SectionCard key={`${s.name}-${i}`} section={s} />)}
        </div>
      </section>
      <TechnicalMetricsPanel metrics={report.technical_metrics} />
      <Disclaimer text={report.disclaimer} />
    </div>
  );
}
```

- [ ] **Step 2: Replace the `complete` branch in `app/page.tsx`**

Find:

```tsx
{state.status === 'complete' && (
  <div className="flex flex-col gap-4">
    <p className="text-sm text-neutral-500">Report ready for {state.report.url}</p>
    <pre ...>{JSON.stringify(...)}</pre>
    <button ...>Analyze another page</button>
  </div>
)}
```

Replace with:

```tsx
{state.status === 'complete' && (
  <div className="flex flex-col gap-6">
    <ReportView report={state.report} />
    <button
      onClick={() => dispatch({ type: 'reset' })}
      className="self-start rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
    >
      Analyze another page
    </button>
  </div>
)}
```

And add the import at the top of `app/page.tsx`:

```tsx
import { ReportView } from '@/components/report/report-view';
```

- [ ] **Step 3: Browser test**

```bash
pnpm dev
# open http://localhost:3000, analyze stripe.com (or any clear landing page)
```

Expected: full report renders — header with screenshot, overall card with 3 score badges + top findings, calibration collapse, 8 dimension cards, N section cards with tabs, technical metrics expandable, disclaimer at bottom.

- [ ] **Step 4: Commit**

```bash
git add components/report/report-view.tsx app/page.tsx
git commit -m "feat: render full report view in complete state"
```

---

## Phase 9 — Error UI

### Task 9.1: Error titles map

**Files:**
- Create: `lib/client/error-titles.ts`

- [ ] **Step 1: Implement**

```ts
import { ErrorCode } from '@/lib/errors';

export function errorTitle(code: string): string {
  switch (code) {
    case ErrorCode.INVALID_URL:           return 'Invalid URL';
    case ErrorCode.UNREACHABLE_URL:       return "Couldn't reach the URL";
    case ErrorCode.BOT_PROTECTION:        return 'Site is bot-protected';
    case ErrorCode.LOGIN_WALL:            return 'Login required';
    case ErrorCode.CONTENT_TOO_SPARSE:    return "Couldn't load enough content";
    case ErrorCode.SCRAPE_TIMEOUT:        return 'Site too slow';
    case ErrorCode.FIRECRAWL_API_ERROR:   return 'Scraping service unavailable';
    case ErrorCode.CLAUDE_API_ERROR:      return 'Analysis service unavailable';
    case ErrorCode.CLAUDE_RATE_LIMIT:     return 'Rate limit reached';
    case ErrorCode.CLAUDE_SCHEMA_INVALID: return 'Unexpected analyzer response';
    case ErrorCode.PIPELINE_TIMEOUT:      return 'Analysis took too long';
    default:                              return 'Something went wrong';
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/client/error-titles.ts
git commit -m "feat: add code → human title map for errors"
```

---

### Task 9.2: ErrorState component

**Files:**
- Create: `components/error-state.tsx`

- [ ] **Step 1: Implement**

```tsx
'use client';

import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertCircle } from 'lucide-react';
import { errorTitle } from '@/lib/client/error-titles';

interface Props {
  code: string;
  message: string;
  retryable: boolean;
  onRetry?: () => void;
  onReset: () => void;
}

export function ErrorState({ code, message, retryable, onRetry, onReset }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{errorTitle(code)}</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
      <div className="flex gap-2">
        {retryable && onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>
        )}
        <Button variant="ghost" size="sm" onClick={onReset}>Try another URL</Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/error-state.tsx
git commit -m "feat: add ErrorState component"
```

---

### Task 9.3: Wire ErrorState into page

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Replace the existing `error` branch**

Replace:

```tsx
{state.status === 'error' && (
  <div className="flex flex-col gap-3 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
    <strong>{state.code}</strong>
    <span>{state.message}</span>
    <button ...>Try another URL</button>
  </div>
)}
```

With:

```tsx
{state.status === 'error' && (
  <ErrorState
    code={state.code}
    message={state.message}
    retryable={state.retryable}
    onRetry={state.retryable ? () => analyze(state.url) : undefined}
    onReset={() => dispatch({ type: 'reset' })}
  />
)}
```

And add the import:

```tsx
import { ErrorState } from '@/components/error-state';
```

- [ ] **Step 2: Manual scenario test**

```bash
pnpm dev
```

In the browser:

1. Submit `not a url`. Expected: ErrorState with title "Invalid URL", no retry button.
2. Submit a site you know to be bot-protected (or temporarily lower `MIN_HTML_LENGTH` in `lib/pipeline/detect.ts` to force `CONTENT_TOO_SPARSE`, then revert). Expected: ErrorState with corresponding title.
3. Stop dev server mid-analysis (network error). Expected: ErrorState "Something went wrong" with Retry.

- [ ] **Step 3: Commit**

```bash
git add app/page.tsx
git commit -m "feat: render ErrorState with retry/reset flows"
```

---

## Phase 10 — Polish + QA

### Task 10.1: Structured per-step logging

**Files:**
- Modify: `lib/pipeline/orchestrator.ts`

- [ ] **Step 1: Add a tiny logger helper at the top of the orchestrator**

```ts
function logStep(jobId: string, step: string, status: string, extra: Record<string, unknown> = {}) {
  const parts = [`[${new Date().toTimeString().slice(0, 8)}]`, `job=${jobId}`, `step=${step}`, `status=${status}`];
  for (const [k, v] of Object.entries(extra)) parts.push(`${k}=${v}`);
  console.log(parts.join(' '));
}
```

- [ ] **Step 2: Call `logStep` after each `yield` event in `runPipeline`**

Example for scrape:

```ts
yield { event: 'step', data: { step: 'scrape', status: 'started' } };
logStep(store.jobId, 'scrape', 'started');
// ... after scrape returns:
logStep(store.jobId, 'scrape', 'done', { durationMs: Date.now() - t, htmlSize: scraped.rawHtml.length });
```

Do the same for parse, identity, content, uiux, complete, and error events.

- [ ] **Step 3: Commit**

```bash
git add lib/pipeline/orchestrator.ts
git commit -m "chore: add structured per-step logs"
```

---

### Task 10.2: Idle state visual polish

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Improve the idle landing copy**

Replace the idle branch:

```tsx
{state.status === 'idle' && (
  <div className="flex flex-col gap-6">
    <div>
      <h2 className="text-xl font-medium">Get a quality report for any landing page</h2>
      <p className="mt-1 text-sm text-neutral-500">Paste a URL. Hawke scrapes it, runs three AI passes, and returns content + UI/UX scores in about a minute.</p>
    </div>
    <UrlInputForm onSubmit={analyze} />
    <p className="text-xs text-neutral-400">Try: stripe.com · linear.app · vercel.com</p>
  </div>
)}
```

- [ ] **Step 2: Commit**

```bash
git add app/page.tsx
git commit -m "chore: polish idle landing copy"
```

---

### Task 10.3: README

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write minimal README**

```markdown
# Hawke

Landing page quality analysis. Paste a URL, get a UI/UX + content quality report.

## Setup

```bash
cp .env.example .env.local
# Fill in ANTHROPIC_API_KEY and FIRECRAWL_API_KEY
pnpm install
pnpm dev
# open http://localhost:3000
```

## Manual pipeline validation

Each step is independently runnable:

```bash
pnpm tsx scripts/scrape.ts <url>           # writes data/jobs/<id>/01-scrape/
pnpm tsx scripts/parse.ts <job_id>         # writes 02-parse/metrics.json
pnpm tsx scripts/identity.ts <job_id>      # writes 03-prompts/1-identity/
pnpm tsx scripts/analyze.ts <job_id>       # runs full pipeline + writes report.json
```

## Tests

```bash
pnpm test                                  # vitest (unit tests for pure logic)
```

## Project structure

See `docs/superpowers/specs/2026-06-04-hawke-core-pipeline-design.md` for the
detailed design. The implementation plan lives at
`docs/superpowers/plans/2026-06-04-hawke-core-pipeline.md`.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README with setup, manual validation, and links"
```

---

### Task 10.4: Final QA pass

- [ ] **Step 1: Run the full test suite**

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm lint
```

Expected: all pass.

- [ ] **Step 2: Browser QA against 5 real sites**

Run dev server. Submit each:
- `stripe.com` (developer marketing)
- `linear.app` (SaaS landing)
- `vercel.com` (developer platform)
- `nytimes.com` (media)
- `airbnb.com` (consumer)

For each, verify:
- Pipeline reaches `complete` within ~90s
- Report header shows correct title and screenshot
- Overall scores are integers 1-10
- All 8 dimension cards render with reasoning
- Sections render with content score; UI/UX score appears when matched, `–` when unmatched
- Top findings appear with correct color badges
- No layout breaking at 1024px width

- [ ] **Step 3: Error scenario QA**

- Submit `xxx`: expect Invalid URL alert
- Submit `https://app.slack.com`: expect Login wall or Bot protection alert
- Stop dev server, submit a URL: expect retry-able error

- [ ] **Step 4: If issues found, file as separate commits**

If a QA finding requires code change, fix and commit:

```bash
git commit -m "fix: <description>"
```

- [ ] **Step 5: Final commit if no fixes needed, just record the pass**

```bash
git commit --allow-empty -m "chore: full qa pass on 5 sites + 3 error scenarios"
```

---

## Self-review notes (filled in by the plan author)

**Spec coverage:**
- Section 2 (stack): covered by Phase 0 (Tasks 0.1–0.4)
- Section 3.1 (request flow), 3.2 (file structure): covered across Phases 1–8
- Section 4.1 (SSE protocol): Task 6.1 (sse helpers), Task 6.2 (orchestrator emits events)
- Section 4.2 (Zod schemas): Task 3.5 (metrics), Task 4.1 (report)
- Section 4.3 (section merge): Task 5.4
- Section 4.4 (overall derivation): Task 5.4 `deriveOverall`
- Section 5.1 (scrape): Tasks 2.1–2.4
- Section 5.2 (parser): Tasks 3.1–3.6
- Section 5.3 (prompts): Tasks 4.2–4.4, 5.1–5.3
- Section 5.4 (orchestrator): Task 6.2
- Section 6 (job storage): Tasks 1.3–1.4
- Section 7 (report UI): Phases 7–8
- Section 8 (error handling): Task 1.2 (types), Phase 2 (detection), Phase 4 (Claude error mapping), Phase 9 (UI)
- Section 9 (build phases): mirrored 1:1 across this plan
- Section 10 (open questions): noted in spec; not in scope here

**Placeholder scan:** clean — every code step has actual code; every command has expected output noted.

**Type consistency:** schema names match across files (`Calibration`, `ContentAnalysis`, etc.). `Report` is extended in Task 8.6.1 with `dimensions`; the spec doesn't list this field explicitly but its 8 sub-items are required by Section 7.2 (DimensionsGrid). The schema extension is the cleanest path to render those.

**Method name consistency:** `runIdentity` / `runContent` / `runUIUX` / `mergeSections` / `deriveOverall` / `buildReport` / `extractMetrics` family all stable.
