import sharp from 'sharp';
import type { RegionT } from '@/lib/schemas/report';

export interface PixelRect { left: number; top: number; width: number; height: number; }

/**
 * Converts a fractional vertical band into a full-width pixel rectangle for the
 * given image dimensions. Clamped so the rectangle always stays within bounds and
 * has at least 1px height (sharp.extract throws otherwise).
 */
export function cropRegion(fullW: number, fullH: number, region: RegionT): PixelRect {
  const top = Math.min(Math.max(0, Math.round(region.top * fullH)), Math.max(0, fullH - 1));
  const rawBottom = Math.round(region.bottom * fullH);
  const height = Math.max(1, Math.min(rawBottom - top, fullH - top));
  return { left: 0, top, width: fullW, height };
}

/** Crops the fractional band out of a full-resolution screenshot buffer into a PNG. */
export async function cropSection(buf: Buffer, region: RegionT): Promise<Buffer> {
  const meta = await sharp(buf).metadata();
  const fullW = meta.width ?? 0;
  const fullH = meta.height ?? 0;
  if (fullW <= 0 || fullH <= 0) throw new Error('cropSection: could not read image dimensions');
  return await sharp(buf).extract(cropRegion(fullW, fullH, region)).png().toBuffer();
}
