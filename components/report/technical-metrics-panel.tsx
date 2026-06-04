'use client';

import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export function TechnicalMetricsPanel({ metrics }: { metrics: TechnicalMetrics }) {
  return (
    <Card className="p-4">
      <Collapsible>
        <CollapsibleTrigger className="group flex w-full items-center justify-between text-left">
          <div>
            <h3 className="text-sm font-medium">Technical metrics</h3>
            <p className="text-xs text-neutral-500">Heading H1 ×{metrics.heading_hierarchy.h1_count}, {metrics.fonts.families.length} fonts, {metrics.palette.count} color clusters, {metrics.buttons.variants} button variants</p>
          </div>
          <ChevronDown className="h-4 w-4 text-neutral-400 transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-4">
          <pre className="overflow-auto rounded bg-neutral-50 p-3 text-xs text-neutral-700">{JSON.stringify(metrics, null, 2)}</pre>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
