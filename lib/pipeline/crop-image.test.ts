import { describe, expect, it } from 'vitest';
import { cropRegion } from './crop-image';

describe('cropRegion', () => {
  it('maps a fractional band to a full-width pixel rectangle', () => {
    expect(cropRegion(1920, 10000, { top: 0, bottom: 0.1 })).toEqual({ left: 0, top: 0, width: 1920, height: 1000 });
  });

  it('handles a bottom band', () => {
    expect(cropRegion(1920, 10000, { top: 0.9, bottom: 1 })).toEqual({ left: 0, top: 9000, width: 1920, height: 1000 });
  });

  it('covers the whole image for {0,1}', () => {
    expect(cropRegion(800, 5000, { top: 0, bottom: 1 })).toEqual({ left: 0, top: 0, width: 800, height: 5000 });
  });

  it('clamps to image bounds and never exceeds height', () => {
    const r = cropRegion(1000, 2000, { top: 0.99, bottom: 1.0 });
    expect(r.top + r.height).toBeLessThanOrEqual(2000);
    expect(r.height).toBeGreaterThanOrEqual(1);
  });

  it('forces a minimum height of 1px for a razor-thin band', () => {
    const r = cropRegion(1000, 2000, { top: 0.5, bottom: 0.5001 });
    expect(r.height).toBeGreaterThanOrEqual(1);
  });
});
