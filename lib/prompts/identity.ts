import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export const IDENTITY_SYSTEM = `You are a web design analyst. Your job is to identify what kind of landing
page this is, who it's for, and what user action it drives. You are NOT
critiquing the page yet — this is calibration.

Respond with strict JSON matching the schema:
- site_type: 3-6 word category (e.g. "developer-focused SaaS landing")
- target_audience: 1-2 sentences describing who the page is built for
- conversion_goal: primary action the page drives (e.g. "start free trial")
- expected_patterns: 3-7 patterns this page type typically has
- expected_sections: 4-8 standard section names in reading order
  (e.g. ["Hero", "Social Proof", "Features", "Pricing", "FAQ", "Footer CTA"])
- confidence_score: 0.0-1.0 — how clearly the page fits this classification

If the page is ambiguous, lower confidence_score and pick the most likely
type. Never refuse or ask for clarification.`;

export interface IdentityUserInput {
  url: string;
  title: string;
  description: string | null;
  ogDescription: string | null;
  metrics: TechnicalMetrics;
  strippedHtmlExcerpt: string;
}

export function buildIdentityUserText(input: IdentityUserInput): string {
  const m = input.metrics;
  const headingCount = m.heading_hierarchy.outline.length;
  const maxLevel = headingCount ? Math.max(...m.heading_hierarchy.outline.map((h) => h.level)) : 0;
  return `URL: ${input.url}

Page metadata:
  Title: ${input.title}
  Description: ${input.description ?? '(none)'}
  OG Description: ${input.ogDescription ?? '(none)'}

Technical metrics summary:
  Headings: H1×${m.heading_hierarchy.h1_count}, outline depth ${maxLevel}, ${headingCount} headings total
  Fonts: ${m.fonts.families.length} families, ${m.fonts.sizes.length} distinct sizes
  Palette: ${m.palette.count} distinct color clusters
  Buttons: ${m.buttons.variants} visual variants

Stripped HTML excerpt (first ~6KB):
${input.strippedHtmlExcerpt}`;
}

export function excerptHtml(strippedHtml: string, maxBytes = 6000): string {
  if (strippedHtml.length <= maxBytes) return strippedHtml;
  return strippedHtml.slice(0, maxBytes) + '\n<!-- truncated -->';
}
