import sharp from 'sharp';

// Tile height for slice-vision. Kept near Anthropic's per-image downscale limit
// (≤1568px long edge / ~1.15 MP) so each ~1440×1000 tile is processed at near-full
// detail instead of being squished like one tall full-page image.
export const SLICE_TILE_PX = 1000;

// Tiles are emitted as JPEG, not PNG. A very tall page (e.g. 0xuck.xyz at ~49k px →
// 49 tiles) produces ~30 MB of PNG, which base64-encoded overflows Anthropic's ~32 MB
// per-request payload limit ("Payload Too Large"). JPEG at this quality is ~5-10× smaller
// with no meaningful loss for reading layout/text — Anthropic downscales every image to
// ~1.15 MP anyway, so PNG's lossless edge is wasted here.
export const SLICE_JPEG_QUALITY = 82;

export interface SliceRange { top: number; height: number; }

/** Splits [0, height) into near-equal contiguous tiles, each ≤ tileH, covering the
 * whole height with no gaps. Returns [] for non-positive inputs. */
export function sliceRanges(height: number, tileH = SLICE_TILE_PX): SliceRange[] {
  if (!(height > 0) || !(tileH > 0)) return [];
  const n = Math.ceil(height / tileH);
  const ranges: SliceRange[] = [];
  let top = 0;
  for (let i = 0; i < n; i++) {
    const bottom = Math.round((height * (i + 1)) / n);
    ranges.push({ top, height: bottom - top });
    top = bottom;
  }
  return ranges;
}

/** Cuts a full-resolution screenshot into ordered top-to-bottom JPEG tiles. */
export async function sliceImage(buf: Buffer, tileH = SLICE_TILE_PX): Promise<Buffer[]> {
  const meta = await sharp(buf).metadata();
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (w <= 0 || h <= 0) return [];
  const tiles: Buffer[] = [];
  for (const r of sliceRanges(h, tileH)) {
    tiles.push(
      await sharp(buf)
        .extract({ left: 0, top: r.top, width: w, height: r.height })
        .jpeg({ quality: SLICE_JPEG_QUALITY, mozjpeg: true })
        .toBuffer(),
    );
  }
  return tiles;
}
