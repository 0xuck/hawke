import { describe, expect, it } from 'vitest';
import { computeCropStyle, isValidRegion } from './crop';

describe('isValidRegion', () => {
  it('accepts a well-ordered band inside [0,1]', () => {
    expect(isValidRegion({ top: 0.2, bottom: 0.4 })).toBe(true);
  });
  it('rejects null', () => {
    expect(isValidRegion(null)).toBe(false);
  });
  it('rejects top >= bottom', () => {
    expect(isValidRegion({ top: 0.5, bottom: 0.5 })).toBe(false);
    expect(isValidRegion({ top: 0.6, bottom: 0.4 })).toBe(false);
  });
  it('rejects out-of-range values', () => {
    expect(isValidRegion({ top: -0.1, bottom: 0.4 })).toBe(false);
    expect(isValidRegion({ top: 0.2, bottom: 1.2 })).toBe(false);
  });
});

describe('computeCropStyle', () => {
  it('computes padding and position for a middle band of a 5x-tall page', () => {
    // aspect H/W = 5, band top=0.2 bottom=0.4 (height 0.2)
    const out = computeCropStyle({ top: 0.2, bottom: 0.4 }, 5);
    expect(out.paddingTop).toBe('100%');          // 0.2 * 5 * 100
    expect(out.backgroundPositionY).toBe('25%');  // 0.2 / (1 - 0.2) * 100
  });

  it('uses 0% position when the band is the whole page', () => {
    const out = computeCropStyle({ top: 0, bottom: 1 }, 3);
    expect(out.paddingTop).toBe('300%');
    expect(out.backgroundPositionY).toBe('0%');
  });

  it('rounds to a stable precision', () => {
    const out = computeCropStyle({ top: 0.1, bottom: 0.3 }, 4);
    // padding: 0.2*4*100 = 80%; position: 0.1/(1-0.2)*100 = 12.5%
    expect(out.paddingTop).toBe('80%');
    expect(out.backgroundPositionY).toBe('12.5%');
  });
});
