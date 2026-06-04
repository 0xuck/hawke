import { describe, expect, it } from 'vitest';
import { readPngDimensions } from './png';

// Minimal 1x1 PNG (width=1, height=1) — IHDR width at bytes 16-19, height 20-23.
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);

describe('readPngDimensions', () => {
  it('reads width and height from the IHDR header', () => {
    expect(readPngDimensions(PNG_1x1)).toEqual({ width: 1, height: 1 });
  });

  it('reads larger dimensions from a synthesized header', () => {
    const buf = Buffer.alloc(24);
    buf.writeUInt32BE(1920, 16);
    buf.writeUInt32BE(8000, 20);
    expect(readPngDimensions(buf)).toEqual({ width: 1920, height: 8000 });
  });

  it('returns zeros for a buffer too small to contain an IHDR', () => {
    expect(readPngDimensions(Buffer.alloc(10))).toEqual({ width: 0, height: 0 });
  });
});
