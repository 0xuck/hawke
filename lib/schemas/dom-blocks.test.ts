import { describe, expect, it } from 'vitest';
import { parseDomBlocks } from './dom-blocks';

const block = (over: Partial<{ index: number; top: number; bottom: number; snippet: string }>) => ({
  index: 0, tag: 'section', id: '', className: '', role: '', snippet: 's', top: 0, bottom: 0.1, ...over,
});

describe('parseDomBlocks', () => {
  it('accepts a valid array and round-trips it', () => {
    const out = parseDomBlocks([block({ index: 0, top: 0, bottom: 0.3 }), block({ index: 1, top: 0.3, bottom: 0.6 })]);
    expect(out.length).toBe(2);
    expect(out[0].bottom).toBe(0.3);
  });

  it('returns [] for non-array / garbage / null / undefined', () => {
    expect(parseDomBlocks(undefined)).toEqual([]);
    expect(parseDomBlocks(null)).toEqual([]);
    expect(parseDomBlocks('nope')).toEqual([]);
    expect(parseDomBlocks([{ wrong: 'shape' }])).toEqual([]);
  });

  it('re-sorts out-of-order blocks by top and re-indexes contiguously', () => {
    const out = parseDomBlocks([
      block({ index: 5, top: 0.6, bottom: 0.9, snippet: 'c' }),
      block({ index: 2, top: 0.0, bottom: 0.3, snippet: 'a' }),
      block({ index: 9, top: 0.3, bottom: 0.6, snippet: 'b' }),
    ]);
    expect(out.map((b) => b.snippet)).toEqual(['a', 'b', 'c']);
    expect(out.map((b) => b.index)).toEqual([0, 1, 2]);
  });

  it('drops blocks where top >= bottom', () => {
    const out = parseDomBlocks([block({ top: 0.5, bottom: 0.5 }), block({ top: 0.6, bottom: 0.4 }), block({ top: 0, bottom: 0.2 })]);
    expect(out.length).toBe(1);
    expect(out[0].top).toBe(0);
  });

  it('clamps top/bottom into [0,1]', () => {
    const out = parseDomBlocks([block({ top: -0.2, bottom: 1.4 })]);
    expect(out[0].top).toBe(0);
    expect(out[0].bottom).toBe(1);
  });
});
