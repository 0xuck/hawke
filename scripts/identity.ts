import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JobStore } from '@/lib/storage/job-store';
import { runIdentity } from '@/lib/pipeline/analyze';
import { parsePage } from '@/lib/pipeline/parse';
import type { ScrapedPage } from '@/lib/pipeline/scrape';
import { readPngDimensions } from '@/lib/pipeline/png';

async function loadJob(jobId: string): Promise<{ scraped: ScrapedPage; strippedHtml: string; storeRoot: string }> {
  const dir = path.join(process.cwd(), 'data', 'jobs', jobId);
  const rawHtml = await fs.readFile(path.join(dir, '01-scrape', 'raw.html'), 'utf-8');
  const screenshot = await fs.readFile(path.join(dir, '01-scrape', 'screenshot.png'));
  const meta = JSON.parse(await fs.readFile(path.join(dir, '01-scrape', 'metadata.json'), 'utf-8'));
  const { strippedHtml } = parsePage(rawHtml);
  const { width: shotW, height: shotH } = readPngDimensions(screenshot);
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    screenshotWidth: shotW,
    screenshotHeight: shotH,
    domBlocks: [],
    actionScreenshotUrl: '',
    actionScreenshotWidth: 0,
    actionScreenshotHeight: 0,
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
