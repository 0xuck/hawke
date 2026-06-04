/**
 * Reads pixel dimensions from a PNG buffer's IHDR chunk.
 * PNG layout: 8-byte signature, then IHDR length+type (8 bytes), then
 * width (4 bytes BE) at offset 16 and height (4 bytes BE) at offset 20.
 * Returns { width: 0, height: 0 } when the buffer is too small.
 */
export function readPngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24) return { width: 0, height: 0 };
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}
