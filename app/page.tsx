'use client';

import { useReducer, useState } from 'react';
import { reducer, sseEventToAction, type AnalysisState } from '@/lib/client/state';
import { streamAnalyze } from '@/lib/client/analyze-client';
import { UrlInputForm } from '@/components/url-input';
import { PipelineProgress } from '@/components/pipeline-progress';
import { ScreenshotPreview } from '@/components/screenshot-preview';
import { ReportView } from '@/components/report/report-view';
import { ErrorState } from '@/components/error-state';

const INITIAL: AnalysisState = { status: 'idle' };

export default function HomePage() {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const [engine, setEngine] = useState<'firecrawl' | 'playwright'>('firecrawl');

  async function analyze(url: string) {
    dispatch({ type: 'submit', url });
    try {
      await streamAnalyze(url, {
        engine,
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

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-8 px-6 py-16">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Hawke</h1>
        <p className="text-sm text-neutral-500">Landing page quality analysis</p>
      </header>

      {state.status === 'idle' && (
        <div className="flex flex-col gap-6">
          <div>
            <h2 className="text-xl font-medium">Get a quality report for any landing page</h2>
            <p className="mt-1 text-sm text-neutral-500">Paste a URL. Hawke scrapes it, runs three AI passes, and returns content + UI/UX scores in about a minute.</p>
          </div>
          <UrlInputForm onSubmit={analyze} />
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <span>Scrape engine:</span>
            {(['firecrawl', 'playwright'] as const).map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEngine(e)}
                className={`rounded border px-2 py-0.5 ${engine === e ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 hover:bg-neutral-50'}`}
              >
                {e}
              </button>
            ))}
          </div>
          <p className="text-xs text-neutral-400">Try: stripe.com · linear.app · vercel.com</p>
        </div>
      )}

      {state.status === 'analyzing' && (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-neutral-500">Analyzing <code className="rounded bg-neutral-100 px-1 py-0.5">{state.url}</code></p>
          <PipelineProgress steps={state.steps} />
          <ScreenshotPreview url={state.partial.screenshotUrl} title={state.partial.title} />
        </div>
      )}

      {state.status === 'complete' && (
        <div className="flex flex-col gap-6">
          <ReportView report={state.report} />
          <button
            onClick={() => dispatch({ type: 'reset' })}
            className="self-start rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
          >
            Analyze another page
          </button>
        </div>
      )}

      {state.status === 'error' && (
        <ErrorState
          code={state.code}
          message={state.message}
          retryable={state.retryable}
          onRetry={state.retryable ? () => analyze(state.url) : undefined}
          onReset={() => dispatch({ type: 'reset' })}
        />
      )}
    </main>
  );
}
