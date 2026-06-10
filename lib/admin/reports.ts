import { promises as fs } from 'node:fs';
import path from 'node:path';
import { list } from '@vercel/blob';
import { REPORT_NAMESPACE } from '@/lib/storage/report-key';

const JOBS_ROOT = path.join(process.cwd(), 'data', 'jobs');

export interface ReportListItem {
  host: string;
  stamp: string;
  url: string;
  finishedAt: string;
  /** Where this entry came from — useful for the UI if we want to flag Blob-only items. */
  source: 'fs' | 'blob';
}

interface JobMeta {
  url?: string;
  status?: string;
  finishedAt?: string;
}

function dedupKey(item: { host: string; stamp: string }): string {
  return `${item.host}/${item.stamp}`;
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

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
}

async function readFilesystem(): Promise<ReportListItem[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(JOBS_ROOT);
  } catch {
    return [];
  }
  const out: ReportListItem[] = [];
  await Promise.all(entries.map(async (jobId) => {
    const metaPath = path.join(JOBS_ROOT, jobId, 'meta.json');
    try {
      const meta = JSON.parse(await fs.readFile(metaPath, 'utf-8')) as JobMeta;
      if (meta.status !== 'success' || !meta.url || !meta.finishedAt) return;
      const stamp = stampFromIso(meta.finishedAt);
      if (!stamp) return;
      out.push({
        host: hostFromUrl(meta.url),
        stamp,
        url: meta.url,
        finishedAt: meta.finishedAt,
        source: 'fs',
      });
    } catch {
      // Skip jobs without a readable meta.
    }
  }));
  return out;
}

async function readBlob(): Promise<ReportListItem[]> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return [];
  try {
    const out: ReportListItem[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: `${REPORT_NAMESPACE}/`, cursor, limit: 1000 });
      for (const blob of page.blobs) {
        // pathname: hawke/<host>/<stamp>/report.json
        const parts = blob.pathname.split('/');
        if (parts.length !== 4 || parts[0] !== REPORT_NAMESPACE || parts[3] !== 'report.json') continue;
        const host = parts[1];
        const stamp = parts[2];
        out.push({
          host,
          stamp,
          url: `https://${host}`,
          finishedAt: blob.uploadedAt instanceof Date ? blob.uploadedAt.toISOString() : new Date(blob.uploadedAt).toISOString(),
          source: 'blob',
        });
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return out;
  } catch (e) {
    console.error('[admin/reports] blob list failed:', e);
    return [];
  }
}

/**
 * Aggregates successful reports from filesystem and Vercel Blob, dedups by `${host}/${stamp}`
 * (filesystem wins when both have an entry — it has the original `url`), and returns the
 * newest first.
 */
export async function listReports(): Promise<ReportListItem[]> {
  const [fsItems, blobItems] = await Promise.all([readFilesystem(), readBlob()]);
  const seen = new Map<string, ReportListItem>();
  for (const item of fsItems) seen.set(dedupKey(item), item);
  for (const item of blobItems) if (!seen.has(dedupKey(item))) seen.set(dedupKey(item), item);
  return Array.from(seen.values()).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}
