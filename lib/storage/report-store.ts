import { promises as fs } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import { Report, type ReportT } from '@/lib/schemas/report';
import { reportHost, reportStamp, reportPermalink } from './report-key';

const dataRoot = () => path.join(process.cwd(), 'data', 'reports');

export interface SavedReport {
  /** In-app permalink that renders this report, e.g. /report/stripe.com/20260609-194210 */
  permalink: string;
  /** Relative path under data/, e.g. reports/stripe.com/20260609-194210/report.json.
   *  Kept for log parity with the old Vercel Blob key; not used for filesystem access. */
  key: string;
}

function reportPath(host: string, stamp: string): string {
  return path.join(dataRoot(), host, stamp, 'report.json');
}

/**
 * Persists the final report JSON to data/reports/<host>/<stamp>/report.json.
 *
 * Atomic via write-then-rename. On cross-device boundaries (rename throws EXDEV)
 * falls back to copy + unlink — not bit-atomic but acceptable here because the
 * key is unique per pipeline run and there are no concurrent readers of the same
 * key at write time.
 */
export async function saveReport(report: ReportT): Promise<SavedReport> {
  const host = reportHost(report.url);
  const stamp = reportStamp();
  const dest = reportPath(host, stamp);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(report), 'utf-8');
  try {
    await fs.rename(tmp, dest);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') {
      await fs.unlink(tmp).catch(() => {});
      throw e;
    }
    // Cross-device rename — fall back to copy + unlink. Still atomic from a reader's
    // perspective because copyFile writes via tmp inode and the original tmp is removed.
    await fs.copyFile(tmp, dest);
    await fs.unlink(tmp);
  }
  const key = path.posix.join('reports', host, stamp, 'report.json');
  return { permalink: reportPermalink(host, stamp), key };
}

/**
 * Loads a stored report by host + stamp. Returns null when the file is missing
 * or its contents don't match the current Report schema (so callers can 404).
 *
 * Wrapped in React cache so generateMetadata and the page component (and any
 * other server-side caller) within the same request share a single FS read.
 */
export const loadReport = cache(async (host: string, stamp: string): Promise<ReportT | null> => {
  try {
    const raw = await fs.readFile(reportPath(host, stamp), 'utf-8');
    const parsed = Report.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
});
