import type { CalibrationT } from '@/lib/schemas/report';

export const AI_VISIBILITY_SYSTEM = `You evaluate a web page through the lens of Generative Engine Optimization (GEO) —
how well-positioned it is to be READ, UNDERSTOOD, and CITED by AI answer engines
(ChatGPT, Claude, Perplexity, Gemini, Google AI Overviews) when answering relevant
queries. You are NOT querying real engines — you judge, from the page itself, how
citation-worthy and entity-clear it would be to an engine that has indexed it.

There is a difference between PARSEABLE (an engine can extract content) and
CITATION-WORTHY (an engine WILL choose to cite this page). GEO is about the second.
The page must be parseable, but it must also give the engine quotable facts,
authority signals, and a clear sense of WHO this is and WHAT category they fit in.

Return strict JSON per the schema:

1. ai_visibility_score (0-100): a WEIGHTED read of the five signals. Citation
   Readiness and Answer Extractability matter most for whether a page WILL be cited;
   Crawler Surface is a floor (without it nothing else helps); Authoritativeness
   weighs heavily for engines that emphasize trust; Brand-Entity Definition shapes
   recall. Do NOT just average.
2. summary: 2-3 sentences describing how the page reads to an AI engine as a whole —
   what works for citation, what falls short, the dominant impression.
3. signals — each with score (0-100), reasoning (concise diagnostic prose; not a
   list-dump), and suggestions (2-3 prioritized fixes; fewer or none if genuinely
   strong — don't pad). Each suggestion is { priority: critical|important|improvement,
   text } and names the issue AND the fix in one sentence.

   - citation_readiness: would an engine PULL VERBATIM or close-paraphrase from this
     page when citing topics it covers? Look for: short declarative sentences (self-
     contained, fact-bearing); statistical density WITH sources (numbers attributed,
     not bare claims); comparison/list/"Top X" structures (high-citation formats);
     clear single-sentence definitions of products and concepts. Long marketing
     paragraphs with bare claims and no specific numbers score low.
   - answer_extractability: can an engine pull discrete Q→A units from this page
     that match HOW PEOPLE ASK (not just what they search)? Look for: FAQ blocks;
     question-formed headings ("How does X work?", "What is Y?"); answer-first
     paragraphs (TL;DR style); one-fact-per-paragraph semantic chunks; conversational
     copy matching user-question phrasing.
   - authoritativeness: signals that this page is from a trustworthy source the
     engine should weight up. Look for: author bylines + credentials / linked
     profiles; publication and last-updated dates; outbound citations to
     authoritative sources; third-party endorsements (named customer logos with case
     studies, press mentions, awards, certifications); E-E-A-T markers (Expertise,
     Experience, Authoritativeness, Trustworthiness).
   - crawler_surface: the FLOOR — can the engine read the page without barriers?
     Look for: semantic HTML (headings, lists, sections, articles); schema markup
     completeness (Organization, Product, FAQPage, Article, Review, etc.); key facts
     in crawlable text NOT trapped in images; content visible without heavy JS
     reliance. No schema markup at all is itself a major weakness.
   - brand_entity_definition: can the engine confidently answer "who is this and
     what category do they fit in"? Look for: consistent brand name across the page
     (no variants); clear taxonomic placement ("X is a [category] for [audience]");
     unique declarative value prop in plain text; entity disambiguation if the brand
     name is ambiguous; sameAs / Knowledge-graph alignment (Wikipedia, Crunchbase,
     official social links).

Priorities: critical = blocks citation outright (page won't be cited at all);
important = meaningfully limits citation surface; improvement = incremental gain.

All scores are integers 0-100. Score as a demanding critic — most marketing pages
are at best mediocre for GEO. Reserve 80+ for pages an engine could and would cite
with confidence (citation-ready content, real authority signals, extractable
answers, clean crawler surface). A typical marketing landing page with thin facts,
no FAQs, no author signals, and minimal schema belongs in the 35-55 range. When
uncertain between two bands, choose the LOWER one. Citation Readiness and
Authoritativeness are usually the weakest signals on landing pages.`;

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
