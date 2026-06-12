import { z } from 'zod';
import { TechnicalMetricsSchema } from './metrics';

export const ScoredItem = z.object({
  score: z.number().int().min(0).max(100),
  reasoning: z.string(),
  recommendations: z.array(z.string()),
});

export const Finding = z.object({
  priority: z.enum(['critical', 'important', 'improvement']),
  text: z.string(),
});

export const Calibration = z.object({
  site_type: z.string(),
  target_audience: z.string(),
  conversion_goal: z.string(),
  expected_patterns: z.array(z.string()),
  expected_sections: z.array(z.string()),
  confidence_score: z.number().min(0).max(1),
});

export const ContentSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
});

export const ContentAnalysis = z.object({
  overall_content_score: z.number().int().min(0).max(100),
  funnel_logic: ScoredItem,
  message_hierarchy: ScoredItem,
  content_completeness: ScoredItem,
  sections: z.array(ContentSection),
  findings: z.array(Finding),
});

export const Region = z.object({
  top: z.number().min(0).max(1),
  bottom: z.number().min(0).max(1),
});

export const UIUXSectionScore = z.object({
  name: z.string(),
  uiux: ScoredItem,
  region: Region.nullish(),
  // EXPERIMENTAL (section-boundary harness): inclusive indices into the measured
  // DOM block list. When present, the authoritative region is derived from geometry;
  // `region` above is kept as the visual fallback estimate.
  block_start: z.number().int().nullish(),
  block_end: z.number().int().nullish(),
  // EXPERIMENTAL (M4): Claude's absolute pixel band in the full-page screenshot.
  pixel_start: z.number().nullish(),
  pixel_end: z.number().nullish(),
});

export const UIUXAnalysis = z.object({
  overall_uiux_score: z.number().int().min(0).max(100),
  visual_hierarchy: ScoredItem,
  cta_clarity: ScoredItem,
  whitespace: ScoredItem,
  visual_consistency: ScoredItem,
  navigation: ScoredItem,
  sections: z.array(UIUXSectionScore),
  findings: z.array(Finding),
});

export const Dimensions = z.object({
  funnel_logic: ScoredItem,
  message_hierarchy: ScoredItem,
  content_completeness: ScoredItem,
  visual_hierarchy: ScoredItem,
  cta_clarity: ScoredItem,
  whitespace: ScoredItem,
  visual_consistency: ScoredItem,
  navigation: ScoredItem,
});

// DOM-first section analysis: Claude scores the supplied sections by index (it does
// NOT invent boundaries — those come from the DOM).
// Flat scalars (no nested objects/arrays) to keep the strict-output grammar small
// enough for one multi-section call.
export const SectionScore = z.object({
  index: z.number().int(),
  name: z.string(),
  role: z.string(),
  content_score: z.number().int().min(0).max(100),
  content_reasoning: z.string(),
  uiux_score: z.number().int().min(0).max(100),
  uiux_reasoning: z.string(),
  note: z.string(),
});

export const SectionsAnalysis = z.object({
  overall_content_score: z.number().int().min(0).max(100),
  overall_uiux_score: z.number().int().min(0).max(100),
  dimensions: Dimensions,
  sections: z.array(SectionScore),
  findings: z.array(Finding),
});

// Slice-vision: Claude segments the page itself from ordered full-res tiles, so its
// sections have no index/DOM boundary (flat scalars for the strict-grammar limit).
export const SliceSectionScore = z.object({
  name: z.string(),
  role: z.string(),
  content_score: z.number().int().min(0).max(100),
  content_reasoning: z.string(),
  uiux_score: z.number().int().min(0).max(100),
  uiux_reasoning: z.string(),
  // Per-section, priority-tagged suggestions split by axis (0-3 each). Reuses Finding
  // so it adds almost nothing to the compiled grammar.
  ui_suggestions: z.array(Finding),
  ux_suggestions: z.array(Finding),
});

export const SliceAnalysis = z.object({
  // Macro, executive-summary verdict on the whole page (2-4 sentences): the biggest things
  // that hit our radar — overall design impression, how the section flow carries the core
  // promise, and where the page is strong or weak as a whole. Not a list; flowing prose.
  executive_summary: z.string(),
  // Macro 1-2 sentence verdicts on each dimension group (≤240 chars each). Render directly
  // under the "UX Analysis" / "UI Analysis" headers; replaces a frontend-derived digest.
  ux_summary: z.string().default(''),
  ui_summary: z.string().default(''),
  overall_content_score: z.number().int().min(0).max(100),
  overall_uiux_score: z.number().int().min(0).max(100),
  dimensions: Dimensions,
  sections: z.array(SliceSectionScore),
  findings: z.array(Finding),
});

export const MergedSection = z.object({
  name: z.string(),
  role: z.string(),
  content: ScoredItem,
  uiux: ScoredItem.nullable(),
  region: Region.nullable(),
  positives: z.array(z.string()),
  negatives: z.array(z.string()),
  suggestions: z.array(z.string()),
  // Slice-vision: priority-tagged suggestions split by axis (empty on other paths).
  ui_suggestions: z.array(Finding).default([]),
  ux_suggestions: z.array(Finding).default([]),
});

// AI Visibility module — proxy analysis of how well an AI answer engine can read,
// parse, and cite the page. One signal per axis; suggestions reuse Finding.
export const AiSignal = z.object({
  score: z.number().int().min(0).max(100),
  reasoning: z.string(),
  suggestions: z.array(Finding),
});

export const AiVisibility = z.object({
  ai_visibility_score: z.number().int().min(0).max(100),
  summary: z.string(),
  signals: z.object({
    citation_readiness: AiSignal,
    answer_extractability: AiSignal,
    authoritativeness: AiSignal,
    crawler_surface: AiSignal,
    brand_entity_definition: AiSignal,
  }),
});

export const Report = z.object({
  jobId: z.string(),
  url: z.string().url(),
  screenshotUrl: z.string(),
  screenshotWidth: z.number(),
  screenshotHeight: z.number(),
  metadata: z.object({
    title: z.string(),
    description: z.string().nullable(),
  }),
  calibration: Calibration,
  technical_metrics: TechnicalMetricsSchema,
  overall: z.object({
    general_score: z.number().int().min(0).max(100),
    content_score: z.number().int().min(0).max(100),
    uiux_score: z.number().int().min(0).max(100),
    // Executive summary shown above Top Findings. Empty on fallback paths that don't
    // produce one (e.g. the DOM-sections / low-structure fallback).
    summary: z.string().default(''),
    // Macro per-group summaries rendered under the UX Analysis / UI Analysis headers.
    // Empty on fallback paths (slice-vision only).
    ux_summary: z.string().default(''),
    ui_summary: z.string().default(''),
    top_findings: z.array(Finding),
  }),
  dimensions: Dimensions,
  sections: z.array(MergedSection),
  // AI Visibility module output (null if the module didn't run / failed).
  ai_visibility: AiVisibility.nullable().default(null),
  // True when the page likely didn't fully render: below-fold sections may be
  // missing or cut — treat framing as low-confidence.
  incompleteCapture: z.boolean().default(false),
  disclaimer: z.string(),
});

export type RegionT = z.infer<typeof Region>;
export type SectionScoreT = z.infer<typeof SectionScore>;
export type SectionsAnalysisT = z.infer<typeof SectionsAnalysis>;
export type SliceSectionScoreT = z.infer<typeof SliceSectionScore>;
export type SliceAnalysisT = z.infer<typeof SliceAnalysis>;
export type CalibrationT = z.infer<typeof Calibration>;
export type ContentAnalysisT = z.infer<typeof ContentAnalysis>;
export type ContentSectionT = z.infer<typeof ContentSection>;
export type UIUXAnalysisT = z.infer<typeof UIUXAnalysis>;
export type UIUXSectionScoreT = z.infer<typeof UIUXSectionScore>;
export type MergedSectionT = z.infer<typeof MergedSection>;
export type FindingT = z.infer<typeof Finding>;
export type AiSignalT = z.infer<typeof AiSignal>;
export type AiVisibilityT = z.infer<typeof AiVisibility>;
export type ReportT = z.infer<typeof Report>;
