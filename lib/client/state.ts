import type { ReportT, CalibrationT, ContentAnalysisT, UIUXAnalysisT } from '@/lib/schemas/report';
import type { StepName } from '@/lib/errors';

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
  | { status: 'complete'; report: ReportT }
  | { status: 'error'; code: string; message: string; step?: StepName; retryable: boolean; url: string };

export type Action =
  | { type: 'submit'; url: string }
  | { type: 'job_started'; jobId: string; url: string }
  | { type: 'step_started'; step: StepName }
  | { type: 'step_done'; step: StepName; durationMs?: number; result?: any; preview?: any }
  | { type: 'complete'; report: ReportT }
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
        nextPartial.screenshotUrl = action.preview.screenshotUrl;
        nextPartial.title = action.preview.metadataTitle;
      }
      if (action.step === 'identity' && action.result) nextPartial.calibration = action.result;
      if (action.step === 'content' && action.result) nextPartial.content = action.result;
      if (action.step === 'uiux' && action.result) nextPartial.uiux = action.result;
      return { ...state, steps: nextSteps, partial: nextPartial };
    }
    case 'complete':
      return { status: 'complete', report: action.report };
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

export function sseEventToAction(ev: { event: string; data: any }): Action | null {
  switch (ev.event) {
    case 'job_started': return { type: 'job_started', jobId: ev.data.jobId, url: ev.data.url };
    case 'step':
      if (ev.data.status === 'started') return { type: 'step_started', step: ev.data.step };
      if (ev.data.status === 'done')    return { type: 'step_done', step: ev.data.step, durationMs: ev.data.durationMs, result: ev.data.result, preview: ev.data.preview };
      return null;
    case 'complete': return { type: 'complete', report: ev.data.report };
    case 'error':    return { type: 'error', code: ev.data.code, message: ev.data.message, step: ev.data.step, retryable: ev.data.retryable };
    default: return null;
  }
}
