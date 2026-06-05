import type {
  CalibrationT, ContentAnalysisT, ContentSectionT, FindingT,
  MergedSectionT, ReportT, UIUXAnalysisT, UIUXSectionScoreT,
} from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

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
  return { general_score, content_score, uiux_score, top_findings };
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
    disclaimer: DISCLAIMER,
  };
}
