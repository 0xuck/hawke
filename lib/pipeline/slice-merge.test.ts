import { describe, expect, it } from 'vitest';
import { packTilesIntoBatches, mergeSliceAnalyses } from './slice-merge';
import type { SliceAnalysisT } from '@/lib/schemas/report';

const tile = (n: number) => Buffer.alloc(n);

describe('packTilesIntoBatches', () => {
  it('keeps everything in one batch when total fits under maxBytes', () => {
    const r = packTilesIntoBatches([tile(5), tile(5), tile(5)], 100, 4);
    expect(r.batches.length).toBe(1);
    expect(r.batches[0].length).toBe(3);
    expect(r.truncated).toBe(false);
    expect(r.droppedTiles).toBe(0);
  });

  it('splits into contiguous batches at the byte boundary, preserving order', () => {
    // maxBytes 10: [4,4] = 8 (next 4 → 12 > 10, new batch), [4,4] = 8, [4]
    const r = packTilesIntoBatches([tile(4), tile(4), tile(4), tile(4), tile(4)], 10, 9);
    expect(r.batches.map((b) => b.length)).toEqual([2, 2, 1]);
    expect(r.truncated).toBe(false);
  });

  it('gives a lone oversized tile its own batch (no infinite split)', () => {
    const r = packTilesIntoBatches([tile(50), tile(3)], 10, 9);
    expect(r.batches.map((b) => b.length)).toEqual([1, 1]);
  });

  it('truncates the tail when batches exceed maxBatches and reports dropped tiles', () => {
    // each tile is its own batch (maxBytes 4, tile 4) → 6 batches, cap 4 → drop last 2
    const r = packTilesIntoBatches(Array.from({ length: 6 }, () => tile(4)), 4, 4);
    expect(r.batches.length).toBe(4);
    expect(r.truncated).toBe(true);
    expect(r.droppedTiles).toBe(2);
  });

  it('returns no batches for an empty tile list', () => {
    expect(packTilesIntoBatches([], 10, 4)).toEqual({ batches: [], truncated: false, droppedTiles: 0 });
  });
});

// ---- mergeSliceAnalyses ----

const scored = (score: number, reasoning = 'r', recs: string[] = []) => ({
  score, reasoning, recommendations: recs,
});
const dims = (score: number, recs: string[] = []) => ({
  funnel_logic: scored(score, 'fl', recs),
  message_hierarchy: scored(score),
  content_completeness: scored(score),
  visual_hierarchy: scored(score),
  cta_clarity: scored(score),
  whitespace: scored(score),
  visual_consistency: scored(score),
  navigation: scored(score),
});
const section = (name: string) => ({
  name, role: 'role', content_score: 50, content_reasoning: 'c',
  uiux_score: 50, uiux_reasoning: 'u', ui_suggestions: [], ux_suggestions: [],
});
const part = (over: number, sectionNames: string[], findings: SliceAnalysisT['findings'] = [], recs: string[] = [], summary = ''): SliceAnalysisT => ({
  executive_summary: summary,
  ux_summary: '',
  ui_summary: '',
  overall_content_score: over,
  overall_uiux_score: over,
  dimensions: dims(over, recs),
  sections: sectionNames.map(section),
  findings,
});

describe('mergeSliceAnalyses', () => {
  it('returns the single part unchanged', () => {
    const p = part(70, ['a']);
    expect(mergeSliceAnalyses([p])).toBe(p);
  });

  it('concatenates sections across batches in order', () => {
    const merged = mergeSliceAnalyses([part(60, ['a', 'b']), part(80, ['c'])]);
    expect(merged.sections.map((s) => s.name)).toEqual(['a', 'b', 'c']);
  });

  it('takes the executive_summary from the batch covering the most sections', () => {
    const merged = mergeSliceAnalyses([part(60, ['a'], [], [], 'small'), part(80, ['b', 'c'], [], [], 'big')]);
    expect(merged.executive_summary).toBe('big');
  });

  it('weights overall + dimension scores by each batch section count', () => {
    // weights 2 and 1 → (60*2 + 90*1)/3 = 70
    const merged = mergeSliceAnalyses([part(60, ['a', 'b']), part(90, ['c'])]);
    expect(merged.overall_content_score).toBe(70);
    expect(merged.overall_uiux_score).toBe(70);
    expect(merged.dimensions.funnel_logic.score).toBe(70);
  });

  it('dedupes + priority-sorts merged findings', () => {
    const merged = mergeSliceAnalyses([
      part(50, ['a'], [{ priority: 'improvement', text: 'X' }, { priority: 'critical', text: 'dup' }]),
      part(50, ['b'], [{ priority: 'critical', text: 'DUP' }, { priority: 'important', text: 'Y' }]),
    ]);
    expect(merged.findings.map((f) => f.priority)).toEqual(['critical', 'important', 'improvement']);
    expect(merged.findings.filter((f) => f.text.toLowerCase() === 'dup').length).toBe(1);
  });

  it('dedupes dimension recommendations', () => {
    const merged = mergeSliceAnalyses([
      part(50, ['a'], [], ['Fix CTA', 'Add proof']),
      part(50, ['b'], [], ['fix cta', 'New thing']),
    ]);
    expect(merged.dimensions.funnel_logic.recommendations).toEqual(['Fix CTA', 'Add proof', 'New thing']);
  });
});
