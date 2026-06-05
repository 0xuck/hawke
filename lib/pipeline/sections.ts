import type { DomBlockT } from '@/lib/schemas/dom-blocks';

export interface DomSection {
  index: number;
  top: number;
  bottom: number;
  snippet: string;
  text: string;
  tag: string;
}

const EPS = 0.005;

/**
 * Turns the measured DOM blocks into a deterministic, gap-free list of logical
 * sections. No vision, no Claude — identical input always yields identical output.
 * 1. keep only top-level blocks (drop any contained in a strictly larger block);
 * 2. sort by position and dedupe near-identical boxes;
 * 3. tile: snap each section's bottom to the next section's top (fill gaps/overlaps),
 *    and the first section's top to 0;
 * 4. merge sub-`minHeight` slivers into the previous section.
 */
export function buildSections(blocks: DomBlockT[], opts?: { minHeight?: number }): DomSection[] {
  const minHeight = opts?.minHeight ?? 0.02;
  if (blocks.length === 0) return [];

  const topLevel = blocks.filter(
    (b) =>
      !blocks.some(
        (a) =>
          a !== b &&
          a.bottom - a.top > b.bottom - b.top &&
          a.top <= b.top + EPS &&
          a.bottom >= b.bottom - EPS,
      ),
  );

  const sorted = [...topLevel].sort((a, b) => a.top - b.top || a.bottom - b.bottom);
  const dedup: DomBlockT[] = [];
  for (const b of sorted) {
    const last = dedup[dedup.length - 1];
    if (last && Math.abs(last.top - b.top) < EPS && Math.abs(last.bottom - b.bottom) < EPS) continue;
    dedup.push(b);
  }

  const tiled = dedup.map((b, i) => ({
    top: i === 0 ? 0 : b.top,
    bottom: i < dedup.length - 1 ? dedup[i + 1].top : b.bottom,
    snippet: b.snippet,
    text: b.text ?? '',
    tag: b.tag,
  }));

  const merged: { top: number; bottom: number; snippet: string; text: string; tag: string }[] = [];
  for (const s of tiled) {
    if (s.bottom - s.top <= 0) continue;
    const prev = merged[merged.length - 1];
    if (prev && s.bottom - s.top < minHeight) {
      prev.bottom = s.bottom;
    } else {
      merged.push({ ...s });
    }
  }

  return merged.map((s, i) => ({ index: i, ...s }));
}
