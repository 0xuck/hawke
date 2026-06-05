import type { ReportT } from '@/lib/schemas/report';
import { Badge } from '@/components/ui/badge';

export function ReportHeader({ report }: { report: ReportT }) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">{report.metadata.title || report.url}</h2>
        <Badge variant="secondary">{report.calibration.site_type}</Badge>
      </div>
      <a href={report.url} target="_blank" rel="noreferrer" className="text-sm text-blue-600 hover:underline">
        {report.url}
      </a>
      {report.incompleteCapture && (
        <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          ⚠ Incomplete capture — the page likely didn&apos;t fully load, so some sections may be missing or cut off.
          Treat the section framing as low-confidence and re-run if needed.
        </div>
      )}
      {report.screenshotUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- external Firecrawl CDN screenshot, not a static asset
        <img
          src={report.screenshotUrl}
          alt={report.metadata.title}
          className="mt-3 max-h-56 w-full rounded-lg border border-neutral-200 object-cover object-top"
        />
      )}
      <p className="text-xs text-neutral-400">Job: {report.jobId}</p>
    </header>
  );
}
