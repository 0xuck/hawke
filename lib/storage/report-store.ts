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
