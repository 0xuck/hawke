import type { ReportT, CalibrationT, ContentAnalysisT, UIUXAnalysisT } from '@/lib/schemas/report';
import type { StepName } from '@/lib/errors';
import type { SseEvent } from '@/lib/sse';

export type StepStatus = 'pending' | 'started' | 'done';
export type StepState = { status: StepStatus; durationMs?: number };
export type Steps = Record<StepName, StepState>;

export const INITIAL_STEPS: Steps = {
  scrape:   { status: 'pending' },
  parse:    { status: 'pending' },
  identity: { status: 'pending' },
  content:  { status: 'pending' },
  uiux:     { status: 'pending' },
};

export type AnalysisState =
  | { status: 'idle' }
  | { status: 'analyzing'; jobId?: string; url: string; steps: Steps;
      partial: { calibration?: CalibrationT; content?: ContentAnalysisT;
                 uiux?: UIUXAnalysisT; screenshotUrl?: string; title?: string } }
  | { status: 'complete'; report: ReportT; permalink?: string }
  | { status: 'error'; code: string; message: string; step?: StepName; retryable: boolean; url: string };

export type Action =
  | { type: 'submit'; url: string }
  | { type: 'job_started'; jobId: string; url: string }
  | { type: 'step_started'; step: StepName }
  | { type: 'step_done'; step: StepName; durationMs?: number; result?: unknown; preview?: unknown }
  | { type: 'complete'; report: ReportT; permalink?: string }
  | { type: 'error'; code: string; message: string; step?: StepName; retryable?: boolean }
  | { type: 'reset' };

export function reducer(state: AnalysisState, action: Action): AnalysisState {
  switch (action.type) {
    case 'submit':
      return { status: 'analyzing', url: action.url, steps: { ...INITIAL_STEPS }, partial: {} };
    case 'job_started':
      if (state.status !== 'analyzing') return state;
      return { ...state, jobId: action.jobId };
    case 'step_started':
      if (state.status !== 'analyzing') return state;
      return { ...state, steps: { ...state.steps, [action.step]: { status: 'started' } } };
    case 'step_done': {
      if (state.status !== 'analyzing') return state;
      const nextSteps = { ...state.steps, [action.step]: { status: 'done', durationMs: action.durationMs } };
      const nextPartial = { ...state.partial };
      if (action.step === 'scrape' && action.preview) {
        const p = action.preview as { screenshotUrl?: string; metadataTitle?: string };
        nextPartial.screenshotUrl = p.screenshotUrl;
        nextPartial.title = p.metadataTitle;
      }
      if (action.step === 'identity' && action.result) nextPartial.calibration = action.result as CalibrationT;
      if (action.step === 'content' && action.result) nextPartial.content = action.result as ContentAnalysisT;
      if (action.step === 'uiux' && action.result) nextPartial.uiux = action.result as UIUXAnalysisT;
      return { ...state, steps: nextSteps, partial: nextPartial };
    }
    case 'complete':
      return { status: 'complete', report: action.report, permalink: action.permalink };
    case 'error':
      return {
        status: 'error',
        code: action.code,
        message: action.message,
        step: action.step,
        retryable: action.retryable ?? false,
        url: state.status === 'analyzing' ? state.url : '',
      };
    case 'reset':
      return { status: 'idle' };
    default:
      return state;
  }
}

export function sseEventToAction(ev: SseEvent): Action | null {
  const d = ev.data as Record<string, unknown>;
  switch (ev.event) {
    case 'job_started': return { type: 'job_started', jobId: d.jobId as string, url: d.url as string };
    case 'step':
      if (d.status === 'started') return { type: 'step_started', step: d.step as StepName };
      if (d.status === 'done')    return { type: 'step_done', step: d.step as StepName, durationMs: d.durationMs as number | undefined, result: d.result, preview: d.preview };
      return null;
    case 'complete': return { type: 'complete', report: d.report as ReportT, permalink: d.permalink as string | undefined };
    case 'error':    return { type: 'error', code: d.code as string, message: d.message as string, step: d.step as StepName | undefined, retryable: d.retryable as boolean | undefined };
    default: return null;
  }
}
