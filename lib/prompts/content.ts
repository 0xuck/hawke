import type { CalibrationT } from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export const CONTENT_SYSTEM = `You are a content & flow analyst. You evaluate the page against the
calibration provided.

CRITICAL — DO NOT flag as defects:
- Edge-clipped cards, faded overlays, half-visible elements may be carousels
  or scroll-revealed content. Treat them as intentional unless clearly broken.
- Hover states, scroll animations, and parallax are not visible in a static
  capture. Do not infer they are missing.

Your task:
1. Detect the page's sections in reading order. Use the calibration's
   expected_sections as your vocabulary. Add any extra sections you find,
   but reuse existing names where possible to allow cross-analysis alignment.

2. For each section, return:
   - score (0-100 integer): content quality
   - reasoning (1-3 sentences)
   - recommendations (0-3 concrete, actionable items)
   - positives (+): what works
   - negatives (-): what doesn't
   - suggestions (→): what could be added or changed

3. Score overall content dimensions (0-100 each, with reasoning + recs):
   - funnel_logic: does the section ordering build toward conversion_goal?
   - message_hierarchy: does the primary message land first and loudest?
   - content_completeness: does the page deliver what expected_patterns promise?

4. Surface 3-7 cross-section findings tagged: critical | important | improvement.

Output strict JSON per the schema. All scores are integers 0-100. Use the full
range and calibrate honestly: 90-100 exceptional, 75-89 strong, 60-74 solid,
45-59 mediocre, 25-44 weak, 0-24 broken/missing. Don't cluster around the middle.`;

export interface ContentUserInput {
  calibration: CalibrationT;
  metrics: TechnicalMetrics;
  strippedHtml: string;
}

export function buildContentUserText(input: ContentUserInput): string {
  return `Calibration:
${JSON.stringify(input.calibration, null, 2)}

Technical metrics:
${JSON.stringify(input.metrics, null, 2)}

Stripped HTML:
${input.strippedHtml}`;
}
