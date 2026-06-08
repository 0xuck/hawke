import type { CalibrationT } from '@/lib/schemas/report';
import type { DomSection } from '@/lib/pipeline/sections';

export const SECTIONS_SYSTEM = `You are a landing-page analyst. The page has ALREADY been split into sections for
you (their boundaries come from the page's DOM — do NOT re-segment or invent
sections). You receive, in reading order, the section list (with an index, vertical
position, tag, and text) plus one cropped screenshot per section, labelled by index.

CRITICAL — DO NOT flag as defects:
- Edge-clipped cards, faded overlays, half-visible elements may be carousels or
  scroll-revealed content. Treat them as intentional unless clearly broken.
- Hover states, scroll animations, and parallax are not visible in a static capture.

Your task — return strict JSON matching the schema:
1. For EACH given section (by its index), return:
   - name: a short human label (e.g. "Hero", "Pricing", "Footer")
   - role: one phrase on its purpose
   - content_score (0-100) + content_reasoning — copy/message quality
   - uiux_score (0-100) + uiux_reasoning — visual design of THIS section's image
   - note: one short line combining the key positive/negative/suggestion
   Return exactly one entry per supplied index; never add or drop sections.
2. Score 8 overall dimensions (0-100 each, reasoning + recs):
   funnel_logic, message_hierarchy, content_completeness, visual_hierarchy,
   cta_clarity, whitespace, visual_consistency, navigation.
3. overall_content_score and overall_uiux_score (0-100 integers).
4. 3-7 cross-page findings tagged: critical | important | improvement.

All scores are integers 0-100. Use the full range and calibrate honestly:
90-100 exceptional, 75-89 strong, 60-74 solid, 45-59 mediocre, 25-44 weak,
0-24 broken/missing. Avoid clustering everything around the middle.`;

export function buildSectionsUserText(calibration: CalibrationT, sections: DomSection[]): string {
  const list = sections
    .map((s) => `[${s.index}] ${s.tag} | ${(s.top * 100).toFixed(0)}%–${(s.bottom * 100).toFixed(0)}% | ${s.text || s.snippet}`)
    .join('\n\n');
  return `Calibration:
${JSON.stringify(calibration, null, 2)}

Sections (index | tag | vertical span | text), in reading order — score each by index.
One cropped screenshot per section follows, each labelled "Section <index>":

${list}`;
}
