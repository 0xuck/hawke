'use client';

import { useReducer, useState } from 'react';
import { reducer, sseEventToAction, type AnalysisState, type Steps } from '@/lib/client/state';
import type { StepName } from '@/lib/errors';
import { streamAnalyze } from '@/lib/client/analyze-client';
import { WelcomePage } from '@/components/redesign/welcome-page';
import { LoadingPage } from '@/components/redesign/loading-page';
import { FLOW_STEPS } from '@/components/redesign/flow-step';
import { ReportPage } from '@/components/redesign/report-page';
import { ErrorState } from '@/components/error-state';

const INITIAL: AnalysisState = { status: 'idle' };
const ENGINE = 'playwright' as const;

// The five Flow steps map 1:1 to these pipeline steps, in order.
const STEP_ORDER: StepName[] = ['scrape', 'parse', 'identity', 'content', 'uiux'];

/** Active Flow step index = the first pipeline step not yet done. */
function activeStep(steps: Steps): number {
  const idx = STEP_ORDER.findIndex((s) => steps[s].status !== 'done');
  return idx === -1 ? STEP_ORDER.length - 1 : idx;
}

export default function HomePage() {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  // Hold the report until the loading page has played through all five steps.
  const [reportReady, setReportReady] = useState(false);

  async function analyze(url: string) {
    setReportReady(false);
    dispatch({ type: 'submit', url });
    try {
      await streamAnalyze(url, {
        engine: ENGINE,
        onEvent: (ev) => {
          const action = sseEventToAction(ev);
          if (action) dispatch(action);
        },
      });
    } catch (e) {
      console.error(e);
      dispatch({ type: 'error', code: 'UNKNOWN', message: 'Network error. Please try again.', retryable: true });
    }
  }

  // Loading: pipeline running, or finished but the loading page is still playing through
  // the remaining steps (so all five are guaranteed visible before the report shows).
  if (state.status === 'analyzing' || (state.status === 'complete' && !reportReady)) {
    const finished = state.status === 'complete';
    return (
      <LoadingPage
        target={finished ? FLOW_STEPS.length : activeStep(state.steps)}
        finished={finished}
        onDone={() => setReportReady(true)}
      />
    );
  }

  // Report: pipeline finished and all steps shown.
  if (state.status === 'complete') {
    return <ReportPage report={state.report} onReset={() => dispatch({ type: 'reset' })} />;
  }

  if (state.status === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg-page p-8">
        <ErrorState
          code={state.code}
          message={state.message}
          retryable={state.retryable}
          onRetry={state.retryable ? () => analyze(state.url) : undefined}
          onReset={() => dispatch({ type: 'reset' })}
        />
      </main>
    );
  }

  // Welcome: enter a URL.
  return <WelcomePage onSubmit={analyze} />;
}
