import type { CalibrationT } from '@/lib/schemas/report';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

export const UIUX_SYSTEM = `You are a UI/UX analyst. You evaluate the page's visual design against the
calibration provided.

CRITICAL — DO NOT flag as defects:
- Edge-clipped cards, faded overlays, half-visible elements may be carousels
  or scroll-revealed content. Treat them as intentional unless clearly broken.
- Hover states, scroll animations, and parallax are not visible in a static
  capture. Do not infer they are missing.

Your task:
1. Score these UI/UX dimensions (1-10 integer, with reasoning + 0-3 recs):
   - visual_hierarchy: does the eye know where to go first?
   - cta_clarity: are primary actions visually unmistakable?
   - whitespace: breathing room, density balance
   - visual_consistency: typography, color, spacing patterns
   - navigation: clarity and discoverability

2. For each section visible in the screenshot, return UI/UX score 1-10 with
   reasoning + recs. Use the calibration's expected_sections as your
   vocabulary; reuse those names to allow merging with the content analysis.

   LOCATING SECTIONS (preferred — use the measured DOM blocks):
   When a numbered "Measured DOM blocks" list is provided, each block is a real
   measured region of the page in reading order. For each section, group the
   consecutive blocks that belong to it and return "block_start" and "block_end"
   (inclusive indices into that list). The system derives the exact pixel region
   from those blocks — so this is the accurate path. Cover the page with no gaps
   where possible; a section may span one or many blocks.

   ALSO ALWAYS return "region": your OWN independent visual estimate of the
   section's vertical extent { "top": <0-1>, "bottom": <0-1> } (fractions of full
   image height, top < bottom), in addition to the block indices. Provide region
   even when you mapped blocks — it is compared against the block-derived region.
   Only if you truly cannot localize a section at all, set block indices and region
   to null. When NO block list is provided, rely on "region" only (block indices null).

3. Surface 3-7 visual findings tagged: critical | important | improvement.

Output strict JSON per the schema. All scores are integers 1-10.`;

export function buildUIUXUserText(calibration: CalibrationT, blocks: DomBlockT[] = []): string {
  const base = `Calibration:
${JSON.stringify(calibration, null, 2)}`;
  if (blocks.length === 0) return base;
  const list = blocks
    .map((b) => {
      const sel = `${b.tag}${b.id ? `#${b.id}` : ''}${b.className ? `.${b.className.split(/\s+/)[0]}` : ''}`;
      const span = `${b.top.toFixed(3)}..${b.bottom.toFixed(3)}`;
      return `${b.index} | ${span} | ${sel} | "${b.snippet}"`;
    })
    .join('\n');
  return `${base}

Measured DOM blocks (index | top..bottom fraction | selector | snippet), top-to-bottom:
${list}`;
}
