export interface Region { top: number; bottom: number; }

export function isValidRegion(region: Region | null | undefined): region is Region {
  if (!region) return false;
  const { top, bottom } = region;
  if (!Number.isFinite(top) || !Number.isFinite(bottom)) return false;
  return top >= 0 && bottom <= 1 && top < bottom;
}

export interface CropStyle { paddingTop: string; backgroundPositionY: string; }

/**
 * Returns CSS for a div with `background-size: 100% auto` showing only the
 * vertical band [top, bottom] (fractions of full page height) of an image with
 * the given aspect ratio (height / width). Width-relative, no pixel measurement.
 */
export function computeCropStyle(region: Region, aspect: number): CropStyle {
  const band = region.bottom - region.top;
  const paddingTop = round(band * aspect * 100);
  const positionY = band >= 1 ? 0 : round((region.top / (1 - band)) * 100);
  return { paddingTop: `${paddingTop}%`, backgroundPositionY: `${positionY}%` };
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
