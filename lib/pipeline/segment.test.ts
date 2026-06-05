import { describe, expect, it } from 'vitest';
import { deriveRegion, applyMethods, resolveLiveRegion, pixelBandToRegion } from './segment';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

const b = (index: number, top: number, bottom: number): DomBlockT => ({
  index, tag: 'section', id: '', className: '', role: '', snippet: '', text: '', top, bottom,
});

const blocks: DomBlockT[] = [b(0, 0, 0.2), b(1, 0.2, 0.5), b(2, 0.5, 0.9), b(3, 0.9, 1)];

describe('deriveRegion', () => {
  it('returns a single block as its own band', () => {
    expect(deriveRegion(blocks, 1, 1)).toEqual({ top: 0.2, bottom: 0.5 });
  });

  it('spans min-top to max-bottom over an inclusive range', () => {
    expect(deriveRegion(blocks, 1, 2)).toEqual({ top: 0.2, bottom: 0.9 });
  });

  it('returns null for null/undefined indices', () => {
    expect(deriveRegion(blocks, null, 2)).toBeNull();
    expect(deriveRegion(blocks, 1, undefined)).toBeNull();
  });

  it('returns null for reversed range (start > end)', () => {
    expect(deriveRegion(blocks, 2, 1)).toBeNull();
  });

  it('returns null for out-of-range indices', () => {
    expect(deriveRegion(blocks, 0, 9)).toBeNull();
    expect(deriveRegion(blocks, -1, 1)).toBeNull();
  });

  it('returns null for empty block list', () => {
    expect(deriveRegion([], 0, 0)).toBeNull();
  });
});

describe('pixelBandToRegion', () => {
  it('normalizes a pixel band by page height', () => {
    expect(pixelBandToRegion(0, 950, 9500)).toEqual({ top: 0, bottom: 0.1 });
  });
  it('clamps out-of-range pixels', () => {
    expect(pixelBandToRegion(-100, 19000, 9500)).toEqual({ top: 0, bottom: 1 });
  });
  it('returns null for null inputs, zero height, or reversed band', () => {
    expect(pixelBandToRegion(null, 950, 9500)).toBeNull();
    expect(pixelBandToRegion(0, 950, 0)).toBeNull();
    expect(pixelBandToRegion(950, 100, 9500)).toBeNull();
  });
});

describe('applyMethods', () => {
  it('derives geometry, vision, and pixel-band regions per section', () => {
    const out = applyMethods(
      [{ name: 'Hero', block_start: 0, block_end: 0, region: { top: 0.01, bottom: 0.18 }, pixel_start: 0, pixel_end: 1900 }],
      blocks,
      19000,
    );
    expect(out[0].regionGeometry).toEqual({ top: 0, bottom: 0.2 });
    expect(out[0].regionVision).toEqual({ top: 0.01, bottom: 0.18 });
    expect(out[0].regionPixel).toEqual({ top: 0, bottom: 0.1 });
  });

  it('leaves geometry null when indices are bad, keeping vision', () => {
    const out = applyMethods([{ name: 'X', block_start: 9, block_end: 9, region: { top: 0.4, bottom: 0.6 } }], blocks, 1000);
    expect(out[0].regionGeometry).toBeNull();
    expect(out[0].regionVision).toEqual({ top: 0.4, bottom: 0.6 });
    expect(out[0].regionPixel).toBeNull();
  });
});

describe('resolveLiveRegion', () => {
  it('prefers geometry, falls back to vision, then null', () => {
    expect(resolveLiveRegion({ name: 'a', block_start: 0, block_end: 0, regionGeometry: { top: 0, bottom: 0.2 }, regionVision: { top: 0.1, bottom: 0.3 }, regionPixel: null })).toEqual({ top: 0, bottom: 0.2 });
    expect(resolveLiveRegion({ name: 'b', block_start: null, block_end: null, regionGeometry: null, regionVision: { top: 0.1, bottom: 0.3 }, regionPixel: null })).toEqual({ top: 0.1, bottom: 0.3 });
    expect(resolveLiveRegion({ name: 'c', block_start: null, block_end: null, regionGeometry: null, regionVision: null, regionPixel: null })).toBeNull();
  });
});
