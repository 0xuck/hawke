import { describe, expect, it } from 'vitest';
import { mergeSections, buildReport, deriveOverall } from './report';
import type { ContentAnalysisT, UIUXAnalysisT, CalibrationT } from '@/lib/schemas/report';

const sampleContent: ContentAnalysisT = {
  overall_content_score: 8,
  funnel_logic:        { score: 8, reasoning: 'r', recommendations: [] },
  message_hierarchy:   { score: 7, reasoning: 'r', recommendations: [] },
  content_completeness:{ score: 9, reasoning: 'r', recommendations: [] },
  sections: [
    { name: 'Hero',     role: 'value prop',  content: { score: 9, reasoning: 'r', recommendations: [] }, positives: [], negatives: [], suggestions: [] },
    { name: 'Features', role: 'list',        content: { score: 7, reasoning: 'r', recommendations: [] }, positives: [], negatives: [], suggestions: [] },
  ],
  findings: [
    { priority: 'critical',   text: 'fix CTA' },
    { priority: 'important',  text: 'reword headline' },
  ],
};

const sampleUiUx: UIUXAnalysisT = {
  overall_uiux_score: 7,
  visual_hierarchy:    { score: 8, reasoning: 'r', recommendations: [] },
  cta_clarity:         { score: 6, reasoning: 'r', recommendations: [] },
  whitespace:          { score: 7, reasoning: 'r', recommendations: [] },
  visual_consistency:  { score: 8, reasoning: 'r', recommendations: [] },
  navigation:          { score: 7, reasoning: 'r', recommendations: [] },
  sections: [
    { name: 'hero',     uiux: { score: 8, reasoning: 'r', recommendations: [] }, region: { top: 0, bottom: 0.25 } },
    { name: 'Pricing',  uiux: { score: 6, reasoning: 'r', recommendations: [] } },
  ],
  findings: [
    { priority: 'improvement', text: 'increase spacing' },
  ],
};

const sampleCalibration: CalibrationT = {
  site_type: 'saas landing',
  target_audience: 'devs',
  conversion_goal: 'trial',
  expected_patterns: [],
  expected_sections: ['Hero', 'Features', 'Pricing'],
  confidence_score: 0.9,
};

describe('mergeSections', () => {
  it('merges uiux into content sections by case-insensitive name', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[0].uiux?.score).toBe(8);
  });

  it('returns uiux:null when no match', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[1].uiux).toBeNull();
  });

  it('carries region from the matched uiux section', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[0].region).toEqual({ top: 0, bottom: 0.25 });
  });

  it('sets region null when the section has no uiux match', () => {
    const merged = mergeSections(sampleContent.sections, sampleUiUx.sections);
    expect(merged[1].region).toBeNull();
  });
});

describe('deriveOverall', () => {
  it('averages content and uiux scores rounded', () => {
    const overall = deriveOverall(sampleContent, sampleUiUx);
    expect(overall.content_score).toBe(8);
    expect(overall.uiux_score).toBe(7);
    expect(overall.general_score).toBe(8);
  });

  it('orders findings critical > important > improvement', () => {
    const overall = deriveOverall(sampleContent, sampleUiUx);
    expect(overall.top_findings[0].priority).toBe('critical');
    expect(overall.top_findings[1].priority).toBe('important');
    expect(overall.top_findings[2].priority).toBe('improvement');
  });

  it('caps top_findings at 5', () => {
    const many: ContentAnalysisT = { ...sampleContent, findings: Array.from({ length: 8 }, (_, i) => ({ priority: 'critical', text: `f${i}` })) };
    const overall = deriveOverall(many, sampleUiUx);
    expect(overall.top_findings.length).toBe(5);
  });
});

describe('buildReport', () => {
  it('produces a Report with disclaimer', () => {
    const report = buildReport({
      jobId: 'abc',
      url: 'https://example.com',
      screenshotUrl: 'https://cdn/x.png',
      screenshotWidth: 1920,
      screenshotHeight: 8000,
      metadata: { title: 't', description: 'd' },
      calibration: sampleCalibration,
      technical_metrics: { heading_hierarchy: { has_h1: true, h1_count: 1, outline: [], is_logical: true },
        color_contrast: { samples: [], avg_ratio: 0, fail_count: 0 },
        fonts: { families: [], sizes: [] },
        palette: { colors: [], count: 0 },
        buttons: { variants: 0, styles: [] } },
      content: sampleContent,
      uiux: sampleUiUx,
    });
    expect(report.disclaimer).toMatch(/static capture/i);
    expect(report.sections.length).toBe(2);
    expect(report.overall.general_score).toBe(8);
    expect(report.dimensions.cta_clarity.score).toBe(6);
    expect(report.screenshotWidth).toBe(1920);
    expect(report.sections[0].region).toEqual({ top: 0, bottom: 0.25 });
  });
});
