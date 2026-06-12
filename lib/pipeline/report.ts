import type {
  CalibrationT, ContentAnalysisT, ContentSectionT, FindingT,
  MergedSectionT, ReportT, UIUXAnalysisT, UIUXSectionScoreT, SectionsAnalysisT, SliceAnalysisT,
} from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';
import type { DomSection } from './sections';

const DISCLAIMER = 'Analysis is based on a static capture. Animations, hover states, and interactive elements are out of scope.';
const PRIORITY_RANK: Record<FindingT['priority'], number> = { critical: 0, important: 1, improvement: 2 };

export function mergeSections(content: ContentSectionT[], uiux: UIUXSectionScoreT[]): MergedSectionT[] {
  const map = new Map(uiux.map((s) => [s.name.toLowerCase(), s]));
  return content.map((c) => {
    const match = map.get(c.name.toLowerCase());
    return {
      name: c.name,
      role: c.role,
      content: c.content,
      uiux: match?.uiux ?? null,
      region: match?.region ?? null,
      positives: c.positives,
      negatives: c.negatives,
      suggestions: c.suggestions,
      ui_suggestions: [],
      ux_suggestions: [],
    };
  });
}

export function deriveOverall(content: ContentAnalysisT, uiux: UIUXAnalysisT) {
  const content_score = content.overall_content_score;
  const uiux_score = uiux.overall_uiux_score;
  const general_score = Math.round((content_score + uiux_score) / 2);
  const combined: FindingT[] = [...content.findings, ...uiux.findings];
  const top_findings = combined
    .slice()
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 5);
  return { general_score, content_score, uiux_score, summary: '', ux_summary: '', ui_summary: '', top_findings };
}

export interface BuildReportInput {
  jobId: string;
  url: string;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  metadata: { title: string; description: string | null };
  calibration: CalibrationT;
  technical_metrics: TechnicalMetrics;
  content: ContentAnalysisT;
  uiux: UIUXAnalysisT;
  incompleteCapture?: boolean;
}

export interface BuildReportFromSectionsInput {
  jobId: string;
  url: string;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  metadata: { title: string; description: string | null };
  calibration: CalibrationT;
  technical_metrics: TechnicalMetrics;
  domSections: DomSection[];
  analysis: SectionsAnalysisT;
  incompleteCapture: boolean;
}

/** Builds the report from DOM-driven sections: regions come from the DOM section
 * boxes (deterministic); Claude's analysis supplies names, scores, and findings. */
export function buildReportFromSections(input: BuildReportFromSectionsInput): ReportT {
  const byIndex = new Map(input.domSections.map((s) => [s.index, s]));
  const sections: MergedSectionT[] = input.analysis.sections.map((s) => {
    const dom = byIndex.get(s.index);
    return {
      name: s.name,
      role: s.role,
      content: { score: s.content_score, reasoning: s.content_reasoning, recommendations: [] },
      uiux: { score: s.uiux_score, reasoning: s.uiux_reasoning, recommendations: [] },
      region: dom ? { top: dom.top, bottom: dom.bottom } : null,
      positives: [],
      negatives: [],
      suggestions: s.note ? [s.note] : [],
      ui_suggestions: [],
      ux_suggestions: [],
    };
  });
  // The DOM-sections fallback path produces no executive summary.
  const summary = '';
  const content_score = input.analysis.overall_content_score;
  const uiux_score = input.analysis.overall_uiux_score;
  const top_findings = input.analysis.findings
    .slice()
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 5);
  return {
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    screenshotWidth: input.screenshotWidth,
    screenshotHeight: input.screenshotHeight,
    metadata: input.metadata,
    calibration: input.calibration,
    technical_metrics: input.technical_metrics,
    overall: {
      general_score: Math.round((content_score + uiux_score) / 2),
      content_score,
      uiux_score,
      summary,
      ux_summary: '',
      ui_summary: '',
      top_findings,
    },
    dimensions: input.analysis.dimensions,
    sections,
    ai_visibility: null,
    incompleteCapture: input.incompleteCapture,
    disclaimer: DISCLAIMER,
  };
}

export interface BuildReportFromSlicesInput {
  jobId: string;
  url: string;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  metadata: { title: string; description: string | null };
  calibration: CalibrationT;
  technical_metrics: TechnicalMetrics;
  analysis: SliceAnalysisT;
  incompleteCapture: boolean;
}

/** Builds the report from Claude's own (slice-vision) sections — no DOM regions
 * (region: null), so the UI shows the section list without per-section crops. */
export function buildReportFromSlices(input: BuildReportFromSlicesInput): ReportT {
  const sections: MergedSectionT[] = input.analysis.sections.map((s) => ({
    name: s.name,
    role: s.role,
    content: { score: s.content_score, reasoning: s.content_reasoning, recommendations: [] },
    uiux: { score: s.uiux_score, reasoning: s.uiux_reasoning, recommendations: [] },
    region: null,
    positives: [],
    negatives: [],
    suggestions: [],
    ui_suggestions: s.ui_suggestions,
    ux_suggestions: s.ux_suggestions,
  }));
  const summary = input.analysis.executive_summary;
  const content_score = input.analysis.overall_content_score;
  const uiux_score = input.analysis.overall_uiux_score;
  const top_findings = input.analysis.findings
    .slice()
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 5);
  return {
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    screenshotWidth: input.screenshotWidth,
    screenshotHeight: input.screenshotHeight,
    metadata: input.metadata,
    calibration: input.calibration,
    technical_metrics: input.technical_metrics,
    overall: {
      general_score: Math.round((content_score + uiux_score) / 2),
      content_score,
      uiux_score,
      summary,
      ux_summary: input.analysis.ux_summary,
      ui_summary: input.analysis.ui_summary,
      top_findings,
    },
    dimensions: input.analysis.dimensions,
    sections,
    ai_visibility: null,
    incompleteCapture: input.incompleteCapture,
    disclaimer: DISCLAIMER,
  };
}

export function buildReport(input: BuildReportInput): ReportT {
  return {
    jobId: input.jobId,
    url: input.url,
    screenshotUrl: input.screenshotUrl,
    screenshotWidth: input.screenshotWidth,
    screenshotHeight: input.screenshotHeight,
    metadata: input.metadata,
    calibration: input.calibration,
    technical_metrics: input.technical_metrics,
    overall: deriveOverall(input.content, input.uiux),
    dimensions: {
      funnel_logic: input.content.funnel_logic,
      message_hierarchy: input.content.message_hierarchy,
      content_completeness: input.content.content_completeness,
      visual_hierarchy: input.uiux.visual_hierarchy,
      cta_clarity: input.uiux.cta_clarity,
      whitespace: input.uiux.whitespace,
      visual_consistency: input.uiux.visual_consistency,
      navigation: input.uiux.navigation,
    },
    sections: mergeSections(input.content.sections, input.uiux.sections),
    ai_visibility: null,
    incompleteCapture: input.incompleteCapture ?? false,
    disclaimer: DISCLAIMER,
  };
}
