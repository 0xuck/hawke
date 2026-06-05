import { describe, expect, it } from 'vitest';
import { isLikelyIncomplete, isTruncatedCapture, MIN_CONTENT_PX } from './capture-guard';

describe('isLikelyIncomplete', () => {
  it('flags a too-short render (≈ one viewport)', () => {
    expect(isLikelyIncomplete(1152)).toBe(true);
  });

  it('accepts a normal multi-viewport page', () => {
    expect(isLikelyIncomplete(5918)).toBe(false);
    expect(isLikelyIncomplete(MIN_CONTENT_PX)).toBe(false);
  });

  it('treats unknown (0) content height as not-incomplete (no signal)', () => {
    expect(isLikelyIncomplete(0)).toBe(false);
  });
});

describe('isTruncatedCapture', () => {
  it('flags a screenshot far shorter than the DOM content (akbank: 1152 of ~3000)', () => {
    expect(isTruncatedCapture(1152, 1920, 1920, 3000)).toBe(true);
  });

  it('accepts a screenshot that matches the content height', () => {
    expect(isTruncatedCapture(5918, 1920, 1920, 5918)).toBe(false);
  });

  it('accounts for device-pixel scaling (screenshot wider than CSS viewport)', () => {
    // vw=1280 CSS, captured at 2560px wide (2x). Content 4000 CSS -> expected 8000px.
    expect(isTruncatedCapture(8000, 2560, 1280, 4000)).toBe(false);
    expect(isTruncatedCapture(2000, 2560, 1280, 4000)).toBe(true);
  });

  it('returns false when inputs are unknown/zero', () => {
    expect(isTruncatedCapture(0, 0, 0, 0)).toBe(false);
    expect(isTruncatedCapture(1152, 1920, 0, 3000)).toBe(false);
  });
});
