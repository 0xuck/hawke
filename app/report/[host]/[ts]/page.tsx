import { notFound } from 'next/navigation';
import { ReportPage } from '@/components/redesign/report-page';
import { loadReport } from '@/lib/storage/report-store';

// Permanent link for a stored report: /report/<host>/<stamp> reads
// hawke/<host>/<stamp>/report.json from Blob and renders the same report view.
// Runtime-only — the report is fetched per request from Blob, never prerendered.
export const dynamic = 'force-dynamic';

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
