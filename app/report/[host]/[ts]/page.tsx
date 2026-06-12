import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ReportPage } from '@/components/redesign/report-page';
import { loadReport } from '@/lib/storage/report-store';

// Permanent link for a stored report: /report/<host>/<stamp> reads
// data/reports/<host>/<stamp>/report.json from the local filesystem and renders
// the same report view. Runtime-only — fetched per request, never prerendered.
export const dynamic = 'force-dynamic';

const cleanUrl = (u: string) =>
  u.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

function truncate(s: string, n: number): string {
  if (s.length <= n) return s;
  // Break on the last whitespace before the limit so we don't slice mid-word.
  const cut = s.slice(0, n - 1).replace(/\s+\S*$/, '');
  return (cut || s.slice(0, n - 1)) + '…';
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ host: string; ts: string }>;
}): Promise<Metadata> {
  const { host, ts } = await params;
  const report = await loadReport(host, ts);
  if (!report) {
    return { title: 'Report not found' };
  }
  const domain = cleanUrl(report.url);
  const title = `${domain} landing page audit`;
  const description = report.overall.summary
    ? truncate(report.overall.summary, 200)
    : `Hawke's UI/UX, content, and AI visibility audit of ${domain}. Overall score ${report.overall.general_score}/100.`;
  const url = `/report/${host}/${ts}`;

  return {
    title,
    description,
    openGraph: {
      title: `${title} — Hawke`,
      description,
      url,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} — Hawke`,
      description,
    },
  };
}

export default async function StoredReportPage({
  params,
}: {
  params: Promise<{ host: string; ts: string }>;
}) {
  const { host, ts } = await params;
  const report = await loadReport(host, ts);
  if (!report) notFound();
  return <ReportPage report={report} />;
}
