'use client';

import type { Steps, StepStatus } from '@/lib/client/state';
import type { StepName } from '@/lib/errors';
import { CheckCircle2, Loader2, Circle } from 'lucide-react';

const STEP_LABELS: Record<StepName, string> = {
  scrape:   'Scraping the page',
  parse:    'Extracting structure',
  identity: 'Identifying site type',
  content:  'Analyzing content & flow',
  uiux:     'Evaluating visual design',
};

const ORDER: StepName[] = ['scrape', 'parse', 'identity', 'content', 'uiux'];

function StepIcon({ status }: { status: StepStatus }) {
  if (status === 'done') return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
  if (status === 'started') return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
  return <Circle className="h-5 w-5 text-neutral-300" />;
}

export function PipelineProgress({ steps }: { steps: Steps }) {
  return (
    <div className="flex flex-col gap-3">
      {ORDER.map((name) => {
        const state = steps[name];
        return (
          <div key={name} className="flex items-center gap-3">
            <StepIcon status={state.status} />
            <span className={state.status === 'pending' ? 'text-neutral-400' : 'text-neutral-900'}>
              {STEP_LABELS[name]}
            </span>
            {state.durationMs && (
              <span className="text-xs text-neutral-400">{(state.durationMs / 1000).toFixed(1)}s</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
