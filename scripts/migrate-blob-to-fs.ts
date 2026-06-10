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
