import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScoreBadge } from '@/components/score-badge';
import type { MergedSectionT } from '@/lib/schemas/report';

function ScoredBody({ reasoning, recommendations }: { score: number; reasoning: string; recommendations: string[] }) {
  return (
    <div className="space-y-2 text-sm">
      <p>{reasoning}</p>
      {recommendations.length > 0 && (
        <ul className="list-inside list-disc text-neutral-600">
          {recommendations.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      )}
    </div>
  );
}

export function SectionCard({ section }: { section: MergedSectionT }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-4">
        <ScoreBadge value={section.content.score} size="md" label="Content" />
        <ScoreBadge value={section.uiux?.score ?? null} size="md" label="UI/UX" />
        <div>
          <h4 className="text-base font-semibold">{section.name}</h4>
          <p className="text-xs text-neutral-500">{section.role}</p>
        </div>
      </div>

      <Tabs defaultValue="content">
        <TabsList>
          <TabsTrigger value="content">Content</TabsTrigger>
          {section.uiux && <TabsTrigger value="uiux">UI/UX</TabsTrigger>}
          <TabsTrigger value="notes">Notes</TabsTrigger>
        </TabsList>
        <TabsContent value="content">
          <ScoredBody {...section.content} />
        </TabsContent>
        {section.uiux && (
          <TabsContent value="uiux">
            <ScoredBody {...section.uiux} />
          </TabsContent>
        )}
        <TabsContent value="notes">
          <div className="space-y-3 text-sm">
            {section.positives.length > 0 && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">+ Positives</div>
                <ul className="list-inside list-disc text-neutral-700">{section.positives.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
            {section.negatives.length > 0 && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-red-700">− Negatives</div>
                <ul className="list-inside list-disc text-neutral-700">{section.negatives.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
            {section.suggestions.length > 0 && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-blue-700">→ Suggestions</div>
                <ul className="list-inside list-disc text-neutral-700">{section.suggestions.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}
