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
