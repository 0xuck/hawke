import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ScoreBadge } from '@/components/score-badge';
import { Findings } from '@/components/findings';
import type { ReportT } from '@/lib/schemas/report';

export function OverallCard({ report }: { report: ReportT }) {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center gap-8">
        <ScoreBadge value={report.overall.general_score} label="Overall" size="xl" />
        <Separator orientation="vertical" className="hidden h-20 md:block" />
        <div className="flex gap-6">
          <ScoreBadge value={report.overall.content_score} label="Content" size="lg" />
          <ScoreBadge value={report.overall.uiux_score} label="UI/UX" size="lg" />
        </div>
      </div>
      <Separator className="my-5" />
      <h3 className="mb-3 text-sm font-medium text-neutral-700">Top findings</h3>
      <Findings items={report.overall.top_findings} />
    </Card>
  );
}
