'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Dropdown } from './dropdown';
import { OutputBox } from './output-box';
import type { SuggestionPriority } from './suggestion-item';

const panel = 'bg-bg-panel rounded-2xl';
const gutter = cn(panel, 'hidden xl:block xl:flex-1');

type S = { priority: SuggestionPriority; text: string };

interface DimensionBox {
  title: string;
  overall: number;
  description: string;
  suggestions: S[];
}
interface Section {
  name: string;
  score: number;
  description: string;
  boxes: DimensionBox[];
}

const FINDINGS: S[] = [
  { priority: 'critical', text: "Lead the hero with the outcome, not the mechanism — the value proposition currently sits below the fold." },
  { priority: 'critical', text: 'Collapse the three competing hero buttons into one primary + one ghost action.' },
  { priority: 'important', text: 'Surface social proof (logos, metrics) earlier to build trust before pricing.' },
  { priority: 'important', text: 'Tighten segment-specific CTAs within each use-case block.' },
  { priority: 'improvement', text: 'A calmer vertical rhythm between sections would make the long scroll feel less dense.' },
];

const SECTIONS: Section[] = [
  {
    name: 'UI / UX Analysis',
    score: 82,
    description:
      'Strong visual hierarchy and a clear conversion funnel. A few competing CTAs and tight spacing in places are the main things holding it back.',
    boxes: [
      {
        title: 'Visual hierarchy',
        overall: 78,
        description:
          'The eye lands on the hero headline first, but secondary CTAs compete with the primary action just below the fold.',
        suggestions: [
          { priority: 'important', text: 'Increase contrast on secondary CTAs so the primary action stays dominant.' },
          { priority: 'improvement', text: 'Reduce the number of competing accent colours in the feature grid.' },
        ],
      },
      {
        title: 'CTA clarity',
        overall: 71,
        description: 'Three hero buttons split intent; the primary action is not visually dominant.',
        suggestions: [
          { priority: 'critical', text: 'Collapse the hero buttons into one primary + one ghost action.' },
          { priority: 'important', text: 'Repeat the primary CTA again after the pricing section.' },
        ],
      },
      {
        title: 'Whitespace',
        overall: 88,
        description: 'Generous, even rhythm overall; only the testimonial block feels slightly cramped.',
        suggestions: [{ priority: 'improvement', text: 'Add a little more breathing room around the testimonial block.' }],
      },
      {
        title: 'Navigation',
        overall: 84,
        description: 'Clear and discoverable, but the nav stays full-height on scroll and costs vertical space.',
        suggestions: [{ priority: 'important', text: 'Condense the sticky nav on scroll to free up vertical space.' }],
      },
    ],
  },
  {
    name: 'Content Analysis',
    score: 79,
    description:
      'Benefit-led messaging with sound funnel logic. The value proposition needs to land faster and shed some jargon.',
    boxes: [
      {
        title: 'Funnel logic',
        overall: 83,
        description:
          'Clear path from value prop → capabilities → social proof → conversion. Multiple entry points serve different segments.',
        suggestions: [{ priority: 'important', text: 'Add a mid-funnel qualification step before the final CTA.' }],
      },
      {
        title: 'Message hierarchy',
        overall: 75,
        description: 'The outcome is buried under the mechanism in the H1, so the value takes too long to land.',
        suggestions: [
          { priority: 'critical', text: 'Front-load the outcome in the H1; move the mechanism to the subhead.' },
          { priority: 'improvement', text: 'Trim adjectives in the feature descriptions.' },
        ],
      },
      {
        title: 'Content completeness',
        overall: 80,
        description: 'Covers the core story, but pricing objections are not addressed before the final CTA.',
        suggestions: [{ priority: 'important', text: 'Add an FAQ / objection-handling block ahead of the final CTA.' }],
      },
    ],
  },
];

export function ReportDemo({ url = 'stripe.com', onLogoClick }: { url?: string; onLogoClick?: () => void }) {
  return (
    <main className="flex h-screen flex-col gap-px overflow-hidden bg-bg-page p-px font-sans text-text-strong-950">
      {/* Header */}
      <header className="flex shrink-0 gap-px">
        <div className={gutter} />
        <div className={cn(panel, 'flex w-full items-center gap-3 p-6 sm:p-8 xl:w-[1200px] xl:flex-none')}>
          <button
            type="button"
            onClick={onLogoClick}
            className="flex items-center gap-2 -mx-2 -my-1 px-2 py-1 rounded-md hover:bg-bg-weak-50 focus-visible:bg-bg-weak-50 focus-visible:outline-none transition-colors"
          >
            <Image src="/redesign/hawke-mark.svg" alt="" width={40} height={32} className="h-7 w-auto" priority />
            <span className="font-display text-2xl leading-none tracking-[-0.192px] sm:text-[32px]">Hawke</span>
          </button>
          <span className="rounded-full bg-stroke-soft-200 px-2 py-0.5 text-[11px] font-medium uppercase leading-3 tracking-[0.22px] text-faded-dark">
            Alpha
          </span>
        </div>
        <div className={gutter} />
      </header>

      {/* Scrollable form — clipped to its mask; only the visible part moves. */}
      <section className="flex min-h-0 flex-1 gap-px">
        <div className={gutter} />
        <div
          className="no-scrollbar min-h-0 w-full overflow-y-auto rounded-t-2xl xl:w-[1200px] xl:flex-none"
          style={{
            maskImage: 'linear-gradient(to bottom, #000 0, #000 calc(100% - 28px), transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0, #000 calc(100% - 28px), transparent 100%)',
          }}
        >
          <div className="flex flex-col gap-px pb-8">
            <Dropdown defaultOpen title={<>Overall Analysis of <span className="text-text-strong-950">{url}</span></>}>
              <OutputBox title="Top Findings" overall={84} ux={82} ui={79} suggestions={FINDINGS} />
            </Dropdown>

            {SECTIONS.map((s, i) => (
              <Dropdown key={s.name} level="h2" score={s.score} title={s.name} description={s.description} defaultOpen={i === 0}>
                <div className="grid grid-cols-1 gap-px lg:grid-cols-2">
                  {s.boxes.map((box) => (
                    <OutputBox key={box.title} {...box} suggestionsHeading />
                  ))}
                </div>
              </Dropdown>
            ))}
          </div>
        </div>
        <div className={gutter} />
      </section>
    </main>
  );
}
