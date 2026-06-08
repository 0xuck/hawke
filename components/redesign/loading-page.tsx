'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { FlowStep, FLOW_STEPS } from './flow-step';

const panel = 'bg-bg-panel rounded-2xl';
const gutter = cn(panel, 'hidden xl:block xl:flex-1');

/**
 * Loading / progress page — Figma "Loading" (node 199675:470). Same bento shell as the
 * welcome page: header + a hero that shows the active scrape/analyze step on the left and
 * a breathing brand mark on the right. `step` pins the active stage (wire it to real
 * pipeline progress); without it, the steps auto-advance for the standalone view.
 */
const MIN_DWELL_MS = 800; // each step stays visible at least this long, even if the
// real pipeline blew through it (e.g. parse is instant) so all five steps are seen.

export function LoadingPage({ step }: { step?: number }) {
  const [auto, setAuto] = useState(0); // standalone preview: cycle through steps
  const [shown, setShown] = useState(0); // driven: catch up to `step` one stage at a time

  // Standalone (no `step`): auto-advance for the static view.
  useEffect(() => {
    if (step !== undefined) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setAuto((a) => (a + 1) % FLOW_STEPS.length), 3500);
    return () => clearInterval(id);
  }, [step]);

  // Driven: advance the shown step toward the real one, dwelling on each.
  useEffect(() => {
    if (step === undefined || shown >= step) return;
    const t = setTimeout(() => setShown((s) => s + 1), MIN_DWELL_MS);
    return () => clearTimeout(t);
  }, [step, shown]);

  const active = Math.min(step === undefined ? auto : shown, FLOW_STEPS.length - 1);
  const current = FLOW_STEPS[active];

  return (
    <main className="flex min-h-screen flex-col gap-px bg-bg-page p-px font-sans text-text-strong-950">
      {/* Header — same as the welcome page */}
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

      {/* Hero — active step | brand-mark loader */}
      <section className="flex flex-1 gap-px">
        <div className={gutter} />
        <div className="flex w-full flex-col gap-px lg:flex-row xl:w-[1200px] xl:flex-none">
          <div className={cn(panel, 'flex flex-1 flex-col justify-center px-8 py-6')}>
            <div key={active} className="animate-[hawke-step-in_500ms_ease-out] motion-reduce:animate-none">
              <FlowStep {...current} />
            </div>
          </div>
          <div className={cn(panel, 'flex min-h-[280px] flex-1 items-center justify-center overflow-hidden p-8')}>
            <Image
              src="/redesign/hawke-mark.svg"
              alt="Loading"
              width={72}
              height={58}
              className="h-[58px] w-[72px] animate-[hawke-pulse_1.6s_ease-in-out_infinite] motion-reduce:animate-none"
            />
          </div>
        </div>
        <div className={gutter} />
      </section>
    </main>
  );
}
