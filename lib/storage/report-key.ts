// Key + permalink scheme for persisted reports.
//
// A successful scan is stored in Vercel Blob under a stable, human-readable key:
//   hawke/<host>/<stamp>/report.json   e.g. hawke/stripe.com/20260609-194210/report.json
// and is revisited at the permalink:
//   /report/<host>/<stamp>
// The constant `hawke/` namespace lives only in the Blob key (it groups this app's
// objects in a shared store); the URL omits it since it never varies.

export const REPORT_NAMESPACE = 'hawke';

/** Registrable host for a scanned URL, www-stripped and lowercased (the key's middle segment). */
export function reportHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
}

/** Sortable UTC timestamp `YYYYMMDD-HHMMSS` — lexical order matches chronological order. */
export function reportStamp(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`
  );
}

/** Blob object key for a report. */
export function reportBlobKey(host: string, stamp: string): string {
  return `${REPORT_NAMESPACE}/${host}/${stamp}/report.json`;
}

/** Permanent in-app URL that renders a stored report. */
export function reportPermalink(host: string, stamp: string): string {
  return `/report/${host}/${stamp}`;
}
