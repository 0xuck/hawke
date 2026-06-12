import type { SliceAnalysisT } from '@/lib/schemas/report';

// Per-request payload ceiling. Anthropic rejects requests over ~32 MB once base64-encoded
// ("Payload Too Large"). Raw JPEG ≤ 20 MB → ~26.7 MB base64 + prompt/JSON overhead stays
// safely under that limit, so each batch is one valid Claude call.
export const SLICE_BATCH_MAX_BYTES = 20 * 1024 * 1024;

// Hard cap on Claude calls for a single page. A pathologically tall page (well past 0xuck's
// ~49k px) would otherwise spawn unbounded calls; beyond this we drop the tail and flag the
// report as an incomplete capture rather than blow up cost/latency.
export const SLICE_MAX_BATCHES = 4;

const DIM_KEYS = [
  'funnel_logic', 'message_hierarchy', 'content_completeness', 'visual_hierarchy',
  'cta_clarity', 'whitespace', 'visual_consistency', 'navigation',
] as const;

const PRIORITY_RANK: Record<'critical' | 'important' | 'improvement', number> = {
  critical: 0, important: 1, improvement: 2,
};

export interface TileBatches {
  batches: Buffer[][];
  truncated: boolean;
  droppedTiles: number;
}

/**
 * Greedily packs ordered tiles into contiguous batches, each ≤ maxBytes, so every batch is
 * a valid single Claude request. Capped at maxBatches: a page needing more has its tail
 * dropped and `truncated` set. A lone tile larger than maxBytes still gets its own batch.
 */
export function packTilesIntoBatches(
  tiles: Buffer[],
  maxBytes = SLICE_BATCH_MAX_BYTES,
  maxBatches = SLICE_MAX_BATCHES,
): TileBatches {
  const batches: Buffer[][] = [];
  let current: Buffer[] = [];
  let bytes = 0;
  for (const tile of tiles) {
    if (current.length > 0 && bytes + tile.length > maxBytes) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(tile);
    bytes += tile.length;
  }
  if (current.length) batches.push(current);

  if (batches.length <= maxBatches) return { batches, truncated: false, droppedTiles: 0 };
  const kept = batches.slice(0, maxBatches);
  const droppedTiles = batches.slice(maxBatches).reduce((n, b) => n + b.length, 0);
  return { batches: kept, truncated: true, droppedTiles };
}

/**
 * Merges per-batch slice analyses (each covering a contiguous vertical chunk of the page)
 * into one whole-page analysis. Sections concatenate in tile order; whole-page judgments
 * (overall scores, dimensions) are weighted by how much of the page each batch covered;
 * findings + recommendations are deduped, priority-sorted, and capped.
 */
export function mergeSliceAnalyses(parts: SliceAnalysisT[]): SliceAnalysisT {
  if (parts.length === 1) return parts[0];

  // Weight each batch by the page it covered (its section count), floored at 1 so an
  // empty batch still nudges the average rather than vanishing.
  const weights = parts.map((p) => Math.max(p.sections.length, 1));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const wavg = (vals: number[]) =>
    Math.round(vals.reduce((acc, v, i) => acc + v * weights[i], 0) / wsum);

  // Primary batch = the one covering the most sections; its reasoning best represents the page.
  let primaryIdx = 0;
  for (let i = 1; i < weights.length; i++) if (weights[i] > weights[primaryIdx]) primaryIdx = i;
  const primary = parts[primaryIdx];

  const dimensions = Object.fromEntries(
    DIM_KEYS.map((key) => [key, {
      score: wavg(parts.map((p) => p.dimensions[key].score)),
      reasoning: primary.dimensions[key].reasoning
        || parts.map((p) => p.dimensions[key].reasoning).find(Boolean) || '',
      recommendations: dedupeStrings(parts.flatMap((p) => p.dimensions[key].recommendations)).slice(0, 4),
    }]),
  ) as SliceAnalysisT['dimensions'];

  return {
    // The primary batch saw the most of the page, so its whole-page verdict represents it best.
    executive_summary: primary.executive_summary || parts.map((p) => p.executive_summary).find(Boolean) || '',
    ux_summary: primary.ux_summary || parts.map((p) => p.ux_summary).find(Boolean) || '',
    ui_summary: primary.ui_summary || parts.map((p) => p.ui_summary).find(Boolean) || '',
    overall_content_score: wavg(parts.map((p) => p.overall_content_score)),
    overall_uiux_score: wavg(parts.map((p) => p.overall_uiux_score)),
    dimensions,
    sections: parts.flatMap((p) => p.sections),
    findings: mergeFindings(parts.flatMap((p) => p.findings)).slice(0, 7),
  };
}

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of items) {
    const k = s.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

function mergeFindings(findings: SliceAnalysisT['findings']): SliceAnalysisT['findings'] {
  const seen = new Set<string>();
  const out: SliceAnalysisT['findings'] = [];
  for (const f of findings) {
    const k = f.text.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(f);
  }
  out.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  return out;
}
