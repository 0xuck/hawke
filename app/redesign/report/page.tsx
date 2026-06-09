import fs from 'node:fs';
import path from 'node:path';
import { ReportPage } from '@/components/redesign/report-page';
import type { ReportT } from '@/lib/schemas/report';

// Preview the real report layout against the most recently stored job report.
function latestReport(): ReportT | null {
  const dir = path.join(process.cwd(), 'data', 'jobs');
  try {
    const jobs = fs
      .readdirSync(dir)
      .filter((j) => fs.existsSync(path.join(dir, j, 'report.json')))
      .sort()
      .reverse();
    if (!jobs.length) return null;
    return JSON.parse(fs.readFileSync(path.join(dir, jobs[0], 'report.json'), 'utf8')) as ReportT;
  } catch {
    return null;
  }
}

export default function ReportPreviewPage() {
  const report = latestReport();
  if (!report) {
    return <main className="flex h-screen items-center justify-center bg-bg-page text-text-sub-600">No stored report yet — run an analysis first.</main>;
  }
  return <ReportPage report={report} />;
}
