const STAMP_RE = /^\d{8}-\d{6}$/;

export interface BlobKey {
  host: string;
  stamp: string;
}

/** Parse `hawke/<host>/<stamp>/report.json` → {host, stamp}. Returns null for anything else. */
export function parseBlobKey(pathname: string): BlobKey | null {
  const parts = pathname.split('/');
  if (parts.length !== 4) return null;
  const [ns, host, stamp, file] = parts;
  if (ns !== 'hawke') return null;
  if (!STAMP_RE.test(stamp)) return null;
  if (file !== 'report.json') return null;
  return { host, stamp };
}
