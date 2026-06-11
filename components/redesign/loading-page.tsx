'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { FlowStep, FLOW_STEPS } from './flow-step';

const panel = 'bg-bg-panel rounded-2xl';
const gutter = cn(panel, 'hidden xl:block xl:flex-1');

const MIN_DWELL_MS = 800; // each step stays visible at least this long, so all five are seen
const LAST = FLOW_STEPS.length - 1;

interface LoadingPageProps {
  /** Step to advance to (driven mode). Omit for the standalone auto-cycling preview. */
  target?: number;
  /** Pipeline finished — play through to the last step, dwell, then call onDone. */
  finished?: boolean;
  onDone?: () => void;
}

/**
 * Loading / progress page — Figma "Loading" (node 199675:470). Header + hero with the
 * active scrape/analyze step (rising in/out, 64px, 300ms) on the left and a breathing
 * brand mark on the right. Driven by `target`/`finished`; auto-cycles standalone.
 */
export function LoadingPage({ target, finished, onDone }: LoadingPageProps) {
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const activeRef = useRef(0);
  const clearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeRef = useRef(Date.now());

  // Advance to `next`: the current step starts exiting (up) in the SAME commit as the
  // next step starts entering (from below), so both animations begin on the same frame.
  const bump = useCallback((next: number) => {
    setLeaving(activeRef.current);
    setActive(next);
    activeRef.current = next;
    if (clearRef.current) clearTimeout(clearRef.current);
    clearRef.current = setTimeout(() => setLeaving(null), 320);
  }, []);

  // Auto-cycle when standalone (no target).
  useEffect(() => {
    if (target !== undefined || finished) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => bump((activeRef.current + 1) % FLOW_STEPS.length), 3500);
    return () => clearInterval(id);
  }, [target, finished, bump]);

  // Driven: advance one stage at a time toward the goal (dwelling on each); when the
  // pipeline is finished, play through to the last step, dwell, then signal done.
  useEffect(() => {
    if (target === undefined && !finished) return;
    const goal = finished ? LAST : Math.min(target ?? 0, LAST);
    if (active < goal) {
      const t = setTimeout(() => bump(active + 1), MIN_DWELL_MS);
      return () => clearTimeout(t);
    }
    if (finished && active >= LAST) {
      const remaining = Math.max(MIN_DWELL_MS, 6000 - (Date.now() - startTimeRef.current));
      const t = setTimeout(() => onDone?.(), remaining);
      return () => clearTimeout(t);
    }
  }, [target, finished, active, onDone, bump]);

  const current = FLOW_STEPS[Math.min(active, LAST)];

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
          <span className="-translate-y-1 rounded-full bg-stroke-soft-200 px-2 py-0.5 text-[11px] font-medium uppercase leading-3 tracking-[0.22px] text-faded-dark">
            Alpha
          </span>
        </div>
        <div className={gutter} />
      </header>

      {/* Hero — active step | brand-mark loader */}
      <section className="flex flex-1 gap-px">
        <div className={gutter} />
        <div className="flex w-full flex-col gap-px lg:flex-row xl:w-[1200px] xl:flex-none">
          <div className={cn(panel, 'flex flex-1 flex-col justify-center px-8 py-6')}>
            <div className="relative w-full max-w-[536px]">
              {leaving !== null && (
                <div
                  key={`out-${leaving}`}
                  className="absolute inset-x-0 top-0 animate-[flow-out_300ms_ease-in_forwards] motion-reduce:hidden"
                >
                  <FlowStep {...FLOW_STEPS[leaving]} />
                </div>
              )}
              <div key={`in-${active}`} className="animate-[flow-in_300ms_ease-out] motion-reduce:animate-none">
                <FlowStep {...current} />
              </div>
            </div>
          </div>
          <div className={cn(panel, 'flex min-h-[280px] flex-1 items-center justify-center overflow-hidden p-8')}>
            <div className="relative size-[100px]">
              <video
                src="/redesign/loading.mp4"
                width={100}
                height={100}
                autoPlay
                loop
                muted
                playsInline
                disablePictureInPicture
                disableRemotePlayback
                controlsList="nodownload nofullscreen noremoteplayback"
                aria-hidden
                tabIndex={-1}
                className="size-full object-contain"
              />
              {/* Absorbs Opera's hover overlay button. The video element itself remains
                  decorative — no useful interactions to lose. */}
              <div className="absolute inset-0" aria-hidden />
            </div>
          </div>
        </div>
        <div className={gutter} />
      </section>
    </main>
  );
}
