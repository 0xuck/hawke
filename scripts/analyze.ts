import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JobStore } from '@/lib/storage/job-store';
import { runContent, runUIUX, runIdentity } from '@/lib/pipeline/analyze';
import { buildReport } from '@/lib/pipeline/report';
import { parsePage } from '@/lib/pipeline/parse';
import type { ScrapedPage } from '@/lib/pipeline/scrape';
import { readPngDimensions } from '@/lib/pipeline/png';

async function readJsonOr<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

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

  const { width: shotW, height: shotH } = readPngDimensions(screenshot);
  // Reload experiment inputs persisted at scrape time (so re-runs use real geometry).
  const domBlocks = await readJsonOr(path.join(dir, '01-scrape', 'dom-blocks.json'), []);
  const actionSS = await readJsonOr(path.join(dir, '01-scrape', 'action-screenshot.json'), { url: '', width: 0, height: 0 });
  const scraped: ScrapedPage = {
    screenshot,
    screenshotUrl: '',
    screenshotWidth: shotW,
    screenshotHeight: shotH,
    domBlocks,
    actionScreenshotUrl: actionSS.url ?? '',
    actionScreenshotWidth: actionSS.width ?? 0,
    actionScreenshotHeight: actionSS.height ?? 0,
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
    screenshotWidth: shotW,
    screenshotHeight: shotH,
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
