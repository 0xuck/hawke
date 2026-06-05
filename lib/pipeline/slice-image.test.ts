import { describe, expect, it } from 'vitest';
import { sliceRanges } from './slice-image';

describe('sliceRanges', () => {
  it('returns one tile when the image fits within tileH', () => {
    expect(sliceRanges(900, 1000)).toEqual([{ top: 0, height: 900 }]);
    expect(sliceRanges(1000, 1000)).toEqual([{ top: 0, height: 1000 }]);
  });

  it('splits into exact equal tiles', () => {
    expect(sliceRanges(3000, 1000)).toEqual([
      { top: 0, height: 1000 },
      { top: 1000, height: 1000 },
      { top: 2000, height: 1000 },
    ]);
  });

  it('distributes the remainder into near-equal tiles that cover the whole height', () => {
    const r = sliceRanges(2500, 1000);
    expect(r.length).toBe(3);
    expect(r[0].top).toBe(0);
    expect(r[r.length - 1].top + r[r.length - 1].height).toBe(2500); // full coverage, no gap
    for (const t of r) expect(t.height).toBeLessThanOrEqual(1000);
  });

  it('is gap-free and contiguous', () => {
    const r = sliceRanges(7777, 1000);
    for (let i = 1; i < r.length; i++) expect(r[i].top).toBe(r[i - 1].top + r[i - 1].height);
  });

  it('returns [] for non-positive inputs', () => {
    expect(sliceRanges(0, 1000)).toEqual([]);
    expect(sliceRanges(1000, 0)).toEqual([]);
  });
});
