import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScoreBadge } from '@/components/score-badge';
import { computeCropStyle, isValidRegion } from '@/lib/client/crop';
import type { MergedSectionT } from '@/lib/schemas/report';

interface SectionCardProps {
  section: MergedSectionT;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
}

function SectionScreenshot({ url, width, height, region }: {
  url: string; width: number; height: number; region: MergedSectionT['region'];
}) {
  if (!url || width <= 0 || height <= 0 || !isValidRegion(region)) return null;
  const { paddingTop, backgroundPositionY } = computeCropStyle(region, height / width);
  return (
    <div
      className="mb-4 w-full overflow-hidden rounded-md border border-neutral-200 bg-neutral-50"
      style={{ maxHeight: 320 }}
    >
      <div
        role="img"
        aria-label="Section screenshot"
        style={{
          width: '100%',
          paddingTop,
          backgroundImage: `url("${url}")`,
          backgroundSize: '100% auto',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: `0 ${backgroundPositionY}`,
        }}
      />
    </div>
  );
}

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

export function SectionCard({ section, screenshotUrl, screenshotWidth, screenshotHeight }: SectionCardProps) {
  return (
    <Card className="p-5">
      <SectionScreenshot
        url={screenshotUrl}
        width={screenshotWidth}
        height={screenshotHeight}
        region={section.region}
      />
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
