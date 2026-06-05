import { describe, expect, it } from 'vitest';
import { isLikelyIncomplete, MIN_CONTENT_PX } from './capture-guard';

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
