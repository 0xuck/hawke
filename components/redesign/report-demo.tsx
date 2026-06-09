'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Dropdown } from './dropdown';
import { OutputBox } from './output-box';
import type { SuggestionPriority } from './suggestion-item';

const panel = 'bg-bg-panel rounded-2xl';
const gutter = cn(panel, 'hidden xl:block xl:flex-1');

type S = { priority: SuggestionPriority; text: string };

interface SectionBox {
  title: string;
  overall: number;
  ux?: number;
  ui?: number;
  suggestions: S[];
}
interface Section {
  name: string;
  score: number;
  description: string;
  boxes: SectionBox[];
}

const FINDINGS: S[] = [
  { priority: 'critical', text: "Lead the hero with the outcome, not the mechanism — the current headline buries the value proposition below the fold." },
  { priority: 'critical', text: 'Add a single, unmistakable primary CTA above the fold; the three competing buttons split intent.' },
  { priority: 'important', text: 'Surface social proof (logos, metrics) earlier to build trust before the pricing section.' },
  { priority: 'important', text: 'Tighten segment-specific CTAs within each use-case block for faster conversion.' },
  { priority: 'improvement', text: 'Calmer vertical rhythm between sections would make the long scroll feel less dense.' },
];

const SECTIONS: Section[] = [
  {
    name: 'UI / UX',
    score: 82,
    description:
      'Clear conversion funnel from hero CTA to product showcase, use-case sections, trust signals, and final CTAs. Multiple entry points serve different segments.',
    boxes: [
      { title: 'Visual hierarchy', overall: 78, suggestions: [
        { priority: 'important', text: 'Increase contrast on secondary CTAs so the primary action stays dominant.' },
        { priority: 'improvement', text: 'Reduce competing accent colours in the feature grid.' },
      ] },
      { title: 'CTA clarity', overall: 71, suggestions: [
        { priority: 'critical', text: 'Collapse the three hero buttons into one primary + one ghost action.' },
        { priority: 'important', text: 'Repeat the primary CTA after the pricing section.' },
      ] },
      { title: 'Whitespace', overall: 88, suggestions: [
        { priority: 'improvement', text: 'Slightly more breathing room around the testimonial block.' },
      ] },
      { title: 'Navigation', overall: 84, suggestions: [
        { priority: 'important', text: 'Make the sticky nav condense on scroll to free vertical space.' },
      ] },
    ],
  },
  {
    name: 'Content',
    score: 79,
    description:
      'Messaging is benefit-led but occasionally leans on jargon. The funnel logic is sound; the value proposition needs to land faster.',
    boxes: [
      { title: 'Message hierarchy', overall: 75, suggestions: [
        { priority: 'critical', text: 'Front-load the outcome in the H1; move the mechanism to the subhead.' },
        { priority: 'improvement', text: 'Trim adjectives in the feature descriptions.' },
      ] },
      { title: 'Funnel logic', overall: 83, suggestions: [
        { priority: 'important', text: 'Add a mid-funnel qualification step before the final CTA.' },
      ] },
    ],
  },
];

export function ReportDemo({ url = 'stripe.com' }: { url?: string }) {
  return (
    <main className="flex h-screen flex-col gap-px overflow-hidden bg-bg-page p-px font-sans text-text-strong-950">
      {/* Header */}
      <header className="flex shrink-0 gap-px">
        <div className={gutter} />
        <div className={cn(panel, 'flex w-full items-center gap-3 p-6 sm:p-8 xl:w-[1200px] xl:flex-none')}>
          <span className="flex items-center gap-2">
            <Image src="/redesign/hawke-mark.svg" alt="" width={40} height={32} className="h-7 w-auto" priority />
            <span className="font-display text-2xl leading-none tracking-[-0.192px] sm:text-[32px]">Hawke</span>
          </span>
          <span className="rounded-full bg-stroke-soft-200 px-2 py-0.5 text-[11px] font-medium uppercase leading-3 tracking-[0.22px] text-faded-dark">
            Beta
          </span>
        </div>
        <div className={gutter} />
      </header>

      {/* Scrollable form — clipped to its mask; only the visible part moves. */}
      <section className="flex min-h-0 flex-1 gap-px">
        <div className={gutter} />
        <div
          className="no-scrollbar min-h-0 w-full overflow-y-auto xl:w-[1200px] xl:flex-none"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0, #000 28px, #000 calc(100% - 28px), transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0, #000 28px, #000 calc(100% - 28px), transparent 100%)',
          }}
        >
          <div className="flex flex-col gap-px py-7">
            <Dropdown
              defaultOpen
              title={<>Overall Analysis of <span className="text-text-strong-950">{url}</span></>}
            >
              <OutputBox title="Top Findings" overall={84} ux={82} ui={79} suggestions={FINDINGS} />
            </Dropdown>

            {SECTIONS.map((s) => (
              <Dropdown key={s.name} level="h2" score={s.score} title={s.name} description={s.description}>
                <div className="grid grid-cols-1 gap-px lg:grid-cols-2">
                  {s.boxes.map((box) => (
                    <OutputBox key={box.title} {...box} />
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
