import type { RegionT } from '@/lib/schemas/report';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Derives an exact section region from an inclusive range of measured DOM blocks:
 * region = { top: min(block.top), bottom: max(block.bottom) } over blocks[start..end].
 * Returns null when the indices are missing, non-integer, out of range, reversed,
 * or the resulting band is degenerate.
 */
export function deriveRegion(
  blocks: DomBlockT[],
  start: number | null | undefined,
  end: number | null | undefined,
): RegionT | null {
  if (start == null || end == null) return null;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 0 || end < 0 || start > end) return null;
  if (start >= blocks.length || end >= blocks.length) return null;
  const range = blocks.slice(start, end + 1);
  if (range.length === 0) return null;
  const top = clamp(Math.min(...range.map((blk) => blk.top)));
  const bottom = clamp(Math.max(...range.map((blk) => blk.bottom)));
  if (!(top < bottom)) return null;
  return { top, bottom };
}

export interface MethodInputSection {
  name: string;
  region?: RegionT | null;
  block_start?: number | null;
  block_end?: number | null;
}

export interface SectionMethods {
  name: string;
  block_start: number | null;
  block_end: number | null;
  regionGeometry: RegionT | null;
  regionVision: RegionT | null;
}

/** Computes both region sources (geometry from blocks, Claude's visual estimate) per section. */
export function applyMethods(sections: MethodInputSection[], blocks: DomBlockT[]): SectionMethods[] {
  return sections.map((s) => ({
    name: s.name,
    block_start: s.block_start ?? null,
    block_end: s.block_end ?? null,
    regionGeometry: deriveRegion(blocks, s.block_start ?? null, s.block_end ?? null),
    regionVision: s.region ?? null,
  }));
}

/** Fallback ladder for the live report region: DOM geometry → Claude vision estimate → null. */
export function resolveLiveRegion(m: SectionMethods): RegionT | null {
  return m.regionGeometry ?? m.regionVision ?? null;
}
