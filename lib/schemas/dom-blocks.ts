import { z } from 'zod';

// top/bottom are intentionally plain numbers (not min(0).max(1)) so a value
// slightly outside the range doesn't reject the whole array — parseDomBlocks
// clamps them instead.
export const DomBlock = z.object({
  index: z.number().int(),
  tag: z.string(),
  id: z.string(),
  className: z.string(),
  role: z.string(),
  snippet: z.string(),
  // Longer innerText excerpt for content scoring (back-compat: defaults to '').
  text: z.string().default(''),
  top: z.number(),
  bottom: z.number(),
});

export const DomBlockArray = z.array(DomBlock);

export type DomBlockT = z.infer<typeof DomBlock>;

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Validates and normalizes a raw DOM-block array (from the page-side measurement
 * script). Returns [] on any shape failure so callers can degrade gracefully.
 * Normalization: clamp top/bottom to [0,1], drop degenerate bands (top >= bottom),
 * sort by top, and re-assign contiguous indices.
 */
export function parseDomBlocks(raw: unknown): DomBlockT[] {
  const parsed = DomBlockArray.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data
    .map((b) => ({ ...b, top: clamp(b.top), bottom: clamp(b.bottom) }))
    .filter((b) => b.top < b.bottom)
    .sort((a, b) => a.top - b.top || a.bottom - b.bottom)
    .map((b, i) => ({ ...b, index: i }));
}
