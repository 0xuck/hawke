import type { ReportT } from '@/lib/schemas/report';
import { ReportHeader } from './report-header';
import { OverallCard } from './overall-card';
import { CalibrationCard } from './calibration-card';
import { DimensionsGrid } from './dimensions-grid';
import { SectionCard } from './section-card';
import { TechnicalMetricsPanel } from './technical-metrics-panel';
import { Disclaimer } from './disclaimer';

export function ReportView({ report }: { report: ReportT }) {
  return (
    <div className="flex flex-col gap-6">
      <ReportHeader report={report} />
      <OverallCard report={report} />
      <CalibrationCard calibration={report.calibration} />
      <section>
        <h3 className="mb-3 text-sm font-medium uppercase tracking-wide text-neutral-500">Dimensions</h3>
        <DimensionsGrid report={report} />
      </section>
      <section>
        <h3 className="mb-3 text-sm font-medium uppercase tracking-wide text-neutral-500">Sections</h3>
        <div className="flex flex-col gap-3">
          {report.sections.map((s, i) => (
            <SectionCard
              key={`${s.name}-${i}`}
              section={s}
              screenshotUrl={report.screenshotUrl}
              screenshotWidth={report.screenshotWidth}
              screenshotHeight={report.screenshotHeight}
            />
          ))}
        </div>
      </section>
      <TechnicalMetricsPanel metrics={report.technical_metrics} />
      <Disclaimer text={report.disclaimer} />
    </div>
  );
}
