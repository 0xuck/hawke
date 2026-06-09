import { put, get } from '@vercel/blob';
import { Report, type ReportT } from '@/lib/schemas/report';
import { reportHost, reportStamp, reportBlobKey, reportPermalink } from './report-key';

export interface SavedReport {
  /** In-app permalink that renders this report, e.g. /report/stripe.com/20260609-194210 */
  permalink: string;
  /** Blob object key, e.g. hawke/stripe.com/20260609-194210/report.json */
  key: string;
}

/** True when a Blob store is wired up. Off in local dev without a store → persistence is skipped. */
export function blobConfigured(): boolean {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

/**
 * Persists ONLY the final report JSON to Vercel Blob under hawke/<host>/<stamp>/report.json.
 * Returns the permalink to revisit it, or null when no Blob store is configured (local dev).
 */
export async function saveReport(report: ReportT): Promise<SavedReport | null> {
  if (!blobConfigured()) return null;
  const host = reportHost(report.url);
  const stamp = reportStamp();
  const key = reportBlobKey(host, stamp);
  await put(key, JSON.stringify(report), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
  });
  return { permalink: reportPermalink(host, stamp), key };
}

/**
 * Loads a stored report by its key. Returns null when the Blob is missing or its
 * contents don't match the current Report schema (so callers can 404 cleanly).
 */
export async function loadReport(host: string, stamp: string): Promise<ReportT | null> {
  if (!blobConfigured()) return null;
  try {
    const result = await get(reportBlobKey(host, stamp), { access: 'public' });
    if (!result?.stream) return null;
    const json = await new Response(result.stream).json();
    const parsed = Report.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
