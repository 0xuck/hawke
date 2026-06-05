import { describe, expect, it } from 'vitest';
import { buildSections } from './sections';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

const blk = (top: number, bottom: number, snippet = 's', tag = 'section'): DomBlockT => ({
  index: 0, tag, id: '', className: '', role: '', snippet, text: snippet, top, bottom,
});

describe('buildSections', () => {
  it('returns [] for no blocks', () => {
    expect(buildSections([])).toEqual([]);
  });

  it('keeps a single block and snaps its top to 0', () => {
    expect(buildSections([blk(0.1, 0.9, 'hero')])).toEqual([
      { index: 0, top: 0, bottom: 0.9, snippet: 'hero', text: 'hero', tag: 'section' },
    ]);
  });

  it('collapses nested children, keeping the top-level container', () => {
    const out = buildSections([
      blk(0, 0.5, 'A'),
      blk(0.1, 0.2, 'child1'),
      blk(0.3, 0.4, 'child2'),
      blk(0.5, 1.0, 'D'),
    ]);
    expect(out.map((s) => s.snippet)).toEqual(['A', 'D']);
    expect(out.map((s) => [s.top, s.bottom])).toEqual([[0, 0.5], [0.5, 1.0]]);
  });

  it('tiles sections by snapping each bottom to the next top (fills gaps)', () => {
    const out = buildSections([blk(0, 0.3, 'A'), blk(0.4, 0.7, 'B')]);
    expect(out.map((s) => [s.top, s.bottom])).toEqual([[0, 0.4], [0.4, 0.7]]);
  });

  it('sorts out-of-order input', () => {
    const out = buildSections([blk(0.5, 0.8, 'C'), blk(0, 0.3, 'A'), blk(0.3, 0.5, 'B')]);
    expect(out.map((s) => s.snippet)).toEqual(['A', 'B', 'C']);
  });

  it('merges sub-minHeight slivers into the previous section', () => {
    const out = buildSections([blk(0, 0.3, 'A'), blk(0.3, 0.31, 'sliver'), blk(0.31, 0.7, 'C')]);
    expect(out.map((s) => s.snippet)).toEqual(['A', 'C']);
    expect(out.map((s) => [s.top, s.bottom])).toEqual([[0, 0.31], [0.31, 0.7]]);
  });
});
