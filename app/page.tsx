'use client';

import { useReducer } from 'react';
import { reducer, sseEventToAction, type AnalysisState } from '@/lib/client/state';
import { streamAnalyze } from '@/lib/client/analyze-client';
import { UrlInputForm } from '@/components/url-input';
import { PipelineProgress } from '@/components/pipeline-progress';
import { ScreenshotPreview } from '@/components/screenshot-preview';

const INITIAL: AnalysisState = { status: 'idle' };

export default function HomePage() {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  async function analyze(url: string) {
    dispatch({ type: 'submit', url });
    try {
      await streamAnalyze(url, {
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
        <UrlInputForm onSubmit={analyze} />
      )}

      {state.status === 'analyzing' && (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-neutral-500">Analyzing <code className="rounded bg-neutral-100 px-1 py-0.5">{state.url}</code></p>
          <PipelineProgress steps={state.steps} />
          <ScreenshotPreview url={state.partial.screenshotUrl} title={state.partial.title} />
        </div>
      )}

      {state.status === 'complete' && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-neutral-500">Report ready for {state.report.url}</p>
          <pre className="overflow-auto rounded bg-neutral-900 p-4 text-xs text-neutral-100">
            {JSON.stringify(state.report, null, 2)}
          </pre>
          <button
            onClick={() => dispatch({ type: 'reset' })}
            className="self-start rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
          >
            Analyze another page
          </button>
        </div>
      )}

      {state.status === 'error' && (
        <div className="flex flex-col gap-3 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <strong>{state.code}</strong>
          <span>{state.message}</span>
          <button
            onClick={() => dispatch({ type: 'reset' })}
            className="self-start rounded border border-red-300 bg-white px-3 py-1.5 hover:bg-red-50"
          >
            Try another URL
          </button>
        </div>
      )}
    </main>
  );
}
