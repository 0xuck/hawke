import { Card } from '@/components/ui/card';
import { ScoreBadge } from '@/components/score-badge';
import type { ReportT } from '@/lib/schemas/report';

function DimensionCard({ title, score, reasoning, recommendations }: {
  title: string; score: number; reasoning: string; recommendations: string[];
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start gap-4">
        <ScoreBadge value={score} size="md" />
        <div className="flex-1">
          <h4 className="text-sm font-semibold">{title}</h4>
          <p className="mt-1 text-sm text-neutral-600">{reasoning}</p>
          {recommendations.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-xs text-neutral-500">
              {recommendations.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

const TITLES: Record<string, string> = {
  funnel_logic:         'Funnel logic',
  message_hierarchy:    'Message hierarchy',
  content_completeness: 'Content completeness',
  visual_hierarchy:     'Visual hierarchy',
  cta_clarity:          'CTA clarity',
  whitespace:           'Whitespace',
  visual_consistency:   'Visual consistency',
  navigation:           'Navigation',
};

export function DimensionsGrid({ report }: { report: ReportT }) {
  const entries = Object.entries(report.dimensions) as [keyof ReportT['dimensions'], ReportT['dimensions'][keyof ReportT['dimensions']]][];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2">
      {entries.map(([key, item]) => (
        <DimensionCard
          key={key}
          title={TITLES[key]}
          score={item.score}
          reasoning={item.reasoning}
          recommendations={item.recommendations}
        />
      ))}
    </div>
  );
}
