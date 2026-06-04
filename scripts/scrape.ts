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
  console.log(`Job:    ${store.jobId}`);
  console.log(`Folder: ${store.rootDir}\n`);
  try {
    console.log(`Scraping ${normalized}...`);
    const t0 = Date.now();
    const scraped = await scrape(normalized);
    const ms = Date.now() - t0;
    await store.writeScrape(
      { screenshot: scraped.screenshot, rawHtml: scraped.rawHtml, metadata: scraped.metadata },
      '',
    );
    await store.finalize('success');
    console.log(`Done in ${ms}ms`);
    console.log(`HTML size:      ${scraped.rawHtml.length} chars`);
    console.log(`Title:          ${scraped.metadata.title}`);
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

main().catch((e) => { console.error(e); process.exit(1); });
