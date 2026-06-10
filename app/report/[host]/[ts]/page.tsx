import { notFound } from 'next/navigation';
import { ReportPage } from '@/components/redesign/report-page';
import { loadReport } from '@/lib/storage/report-store';

// Permanent link for a stored report: /report/<host>/<stamp> reads
// data/reports/<host>/<stamp>/report.json from the local filesystem and renders
// the same report view. Runtime-only — fetched per request, never prerendered.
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
