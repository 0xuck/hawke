import type { CalibrationT } from '@/lib/schemas/report';

export const AI_VISIBILITY_SYSTEM = `You evaluate a web page the way an AI answer engine (ChatGPT, Perplexity, Claude,
Gemini) would when deciding whether to read, understand, and CITE it in an answer. You
are NOT querying real engines — you judge, from the page itself, how readable, parseable,
and citable it is. Ask yourself: how easily can I extract who this is, what they offer,
for whom, and the concrete facts an answer would need?

Return strict JSON per the schema:
1. ai_visibility_score (0-100): a WEIGHTED read of the five signals — structural_clarity
   and answerability matter most for citability. Do NOT just average.
2. summary: 2-3 sentences describing how the page reads to an AI engine as a whole —
   funnel logic, entry points, and how information flows.
3. signals — each with score (0-100), reasoning (a concise assessment of the current
   state; do not dump a list of problems here), and suggestions (2-3 concrete, prioritized
   fixes; fewer or none if the signal is genuinely strong — don't pad). Each suggestion is
   { priority: critical|important|improvement, text } and names the issue AND the fix:
   - structural_clarity: heading hierarchy, semantic HTML, clean section boundaries — can
     an AI parse the page into meaningful chunks?
   - answerability: does the page state facts clearly and extractably, or is the key
     information buried inside marketing prose?
   - factual_density: concrete information (what it does, for whom, how) vs. vague slogans
     — AI engines cite specifics, not taglines.
   - metadata_quality: title, description, and schema markup — do they send accurate
     signals about what the page is? (No schema markup is itself a weakness.)
   - entity_clarity: are the brand, product, and people named clearly and unambiguously —
     can AI answer "who is this, what do they do"?

Priorities: critical = blocks AI comprehension, fix first; important = meaningfully limits
visibility; improvement = incremental gain.
Useful fixes to consider: add schema markup (Organization, Product, FAQ); add an FAQ
section (answer engines cite Q&A heavily); state the value proposition in plain text in
the first paragraph; strengthen entity information; move key facts out of images into
crawlable text.

All scores are integers 0-100. Score as a demanding critic — a page that reads fine for a
human is often only mediocre for an AI engine, so do NOT inflate. Reserve 80+ for pages an
answer engine could cite with little effort (clear structure, schema markup, extractable
facts); a typical marketing landing page with thin structure and few hard facts belongs in
the 45-65 range. When uncertain between two bands, choose the LOWER one. Factual density and
entity clarity are often the weakest signals on marketing-heavy landing pages.`;

export function buildAiVisibilityUserText(input: {
  calibration: CalibrationT;
  metadata: { title: string; description: string | null; ogDescription: string | null };
  strippedHtmlExcerpt: string;
  structuredData: string;
}): string {
  const { calibration, metadata, strippedHtmlExcerpt, structuredData } = input;
  return `Calibration (site identity context):
${JSON.stringify(calibration, null, 2)}

Metadata:
- title: ${metadata.title || '—'}
- description: ${metadata.description ?? '—'}
- ogDescription: ${metadata.ogDescription ?? '—'}

Structured data (JSON-LD / microdata) detected on the page: ${structuredData}

Page structure (stripped HTML — semantic content):
${strippedHtmlExcerpt}

A screenshot of the page is attached. Use it to spot key facts trapped inside images
(logos, infographics, hero graphics) that are NOT in the crawlable text above.`;
}
