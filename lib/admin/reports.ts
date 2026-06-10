import { promises as fs } from 'node:fs';
import path from 'node:path';

const dataDir = () => path.join(process.cwd(), 'data');
const jobsRoot = () => path.join(dataDir(), 'jobs');
const reportsRoot = () => path.join(dataDir(), 'reports');

export interface ReportListItem {
  host: string;
  stamp: string;
  url: string;
  finishedAt: string;
}

interface JobMeta {
  url?: string;
  status?: string;
  finishedAt?: string;
}

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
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

/** Reverse of stampFromIso — used so the reports tree can sort against job timestamps. */
function stampToIso(stamp: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(stamp);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  return `${y}-${mo}-${d}T${h}:${mi}:${s}.000Z`;
}

async function readFromJobs(): Promise<ReportListItem[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(jobsRoot());
  } catch {
    return [];
  }
  const out: ReportListItem[] = [];
  await Promise.all(entries.map(async (jobId) => {
    try {
      const meta = JSON.parse(
        await fs.readFile(path.join(jobsRoot(), jobId, 'meta.json'), 'utf-8'),
      ) as JobMeta;
      if (meta.status !== 'success' || !meta.url || !meta.finishedAt) return;
      const stamp = stampFromIso(meta.finishedAt);
      if (!stamp) return;
      out.push({ host: hostFromUrl(meta.url), stamp, url: meta.url, finishedAt: meta.finishedAt });
    } catch {
      // Skip jobs without a readable meta.
    }
  }));
  return out;
}

async function readFromReports(): Promise<ReportListItem[]> {
  let hosts: string[];
  try {
    hosts = await fs.readdir(reportsRoot());
  } catch {
    return [];
  }
  const out: ReportListItem[] = [];
  await Promise.all(hosts.map(async (host) => {
    const hostDir = path.join(reportsRoot(), host);
    let stamps: string[];
    try {
      stamps = await fs.readdir(hostDir);
    } catch {
      return;
    }
    await Promise.all(stamps.map(async (stamp) => {
      const reportPath = path.join(hostDir, stamp, 'report.json');
      try {
        const raw = await fs.readFile(reportPath, 'utf-8');
        const json = JSON.parse(raw) as { url?: string };
        const url = typeof json.url === 'string' ? json.url : `https://${host}`;
        const iso = stampToIso(stamp);
        const finishedAt = iso ?? new Date(0).toISOString();
        if (!iso) console.warn(`[admin/reports] malformed stamp ignored: ${host}/${stamp}`);
        out.push({ host, stamp, url, finishedAt });
      } catch {
        // Skip unreadable reports.
      }
    }));
  }));
  return out;
}

/**
 * Aggregates successful reports from data/jobs/ and data/reports/, dedups by
 * `${host}/${stamp}` (jobs win — they carry the canonical original URL), and
 * returns newest first.
 */
export async function listReports(): Promise<ReportListItem[]> {
  const [jobs, reports] = await Promise.all([readFromJobs(), readFromReports()]);
  const seen = new Map<string, ReportListItem>();
  for (const item of jobs) seen.set(`${item.host}/${item.stamp}`, item);
  for (const item of reports) {
    const k = `${item.host}/${item.stamp}`;
    if (!seen.has(k)) seen.set(k, item);
  }
  return Array.from(seen.values()).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}
