'use client';

import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import type { CalibrationT } from '@/lib/schemas/report';

export function CalibrationCard({ calibration }: { calibration: CalibrationT }) {
  return (
    <Card className="p-4">
      <Collapsible>
        <CollapsibleTrigger className="group flex w-full items-center justify-between text-left">
          <div>
            <h3 className="text-sm font-medium">Page calibration</h3>
            <p className="text-xs text-neutral-500">{calibration.site_type} • confidence {(calibration.confidence_score * 100).toFixed(0)}%</p>
          </div>
          <ChevronDown className="h-4 w-4 text-neutral-400 transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-4 space-y-3 text-sm">
          <div>
            <div className="text-xs font-medium text-neutral-500">Target audience</div>
            <div>{calibration.target_audience}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-neutral-500">Conversion goal</div>
            <div>{calibration.conversion_goal}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-neutral-500">Expected patterns</div>
            <ul className="list-inside list-disc">
              {calibration.expected_patterns.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </div>
          <div>
            <div className="text-xs font-medium text-neutral-500">Expected sections</div>
            <div className="text-xs text-neutral-700">{calibration.expected_sections.join(' → ')}</div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
