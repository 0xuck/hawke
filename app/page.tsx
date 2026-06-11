'use client';

import { useReducer, useState } from 'react';
import { reducer, sseEventToAction, type AnalysisState, type Steps } from '@/lib/client/state';
import type { StepName } from '@/lib/errors';
import { streamAnalyze } from '@/lib/client/analyze-client';
import { WelcomePage } from '@/components/redesign/welcome-page';
import { LoadingPage } from '@/components/redesign/loading-page';
import { FLOW_STEPS } from '@/components/redesign/flow-step';
import { ReportPage } from '@/components/redesign/report-page';
import { ErrorPage } from '@/components/redesign/error-page';

const INITIAL: AnalysisState = { status: 'idle' };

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
    // Reset the URL bar to the root so any stale permalink from a previous report is cleared.
    window.history.replaceState(null, '', '/');
    try {
      await streamAnalyze(url, {
        onEvent: (ev) => {
          const action = sseEventToAction(ev);
          if (action) dispatch(action);
          // When the pipeline finishes, push the permalink into the address bar without
          // adding a back-button entry (replaceState). This lets the user share/refresh
          // the URL and land directly on the report page.
          if (ev.event === 'complete') {
            const d = ev.data as Record<string, unknown>;
            if (d?.permalink) {
              window.history.replaceState(null, '', d.permalink as string);
            }
          }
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
      <ErrorPage
        code={state.code}
        onRetry={state.url ? () => analyze(state.url) : undefined}
        onReset={() => dispatch({ type: 'reset' })}
        onLogoClick={() => dispatch({ type: 'reset' })}
      />
    );
  }

  // Welcome: enter a URL.
  return <WelcomePage onSubmit={analyze} onLogoClick={() => dispatch({ type: 'reset' })} />;
}
