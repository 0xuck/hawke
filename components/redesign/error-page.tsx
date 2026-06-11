'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { errorDisplay } from '@/lib/errors';

const panel = 'bg-bg-panel rounded-2xl';
/** Decorative gutter panels — only on xl, where there's room beside the centred column. */
const gutter = cn(panel, 'hidden xl:block xl:flex-1');

interface Props {
  /** The pipeline ErrorCode (or any string) — resolved to a 4-digit code + terse reason. */
  code: string;
  /** Re-run the same analysis. Omitted when there's nothing to retry. */
  onRetry?: () => void;
  /** Return to the welcome screen. */
  onReset: () => void;
  /** Navigate back to the welcome screen from the logo. Falls back to onReset if omitted. */
  onLogoClick?: () => void;
}

/** A single error screen for anything that interrupts an analysis. The specific failure is
 * conveyed only by the numeric code + short reason; the headline and copy stay constant. */
export function ErrorPage({ code, onRetry, onReset, onLogoClick }: Props) {
  const { code: num, reason } = errorDisplay(code);

  return (
    <main className="flex h-screen flex-col gap-px overflow-hidden bg-bg-page p-px font-sans text-text-strong-950">
      {/* Header — same shell as the welcome/report screens. */}
      <header className="flex shrink-0 gap-px">
        <div className={gutter} />
        <div className={cn(panel, 'flex w-full items-center gap-3 p-6 sm:p-8 xl:w-[1200px] xl:flex-none')}>
          <button
            type="button"
            onClick={onLogoClick ?? onReset}
            className="flex items-center gap-2 -mx-2 -my-1 px-2 py-1 rounded-md hover:bg-bg-weak-50 focus-visible:bg-bg-weak-50 focus-visible:outline-none transition-colors"
          >
            <Image src="/redesign/hawke-mark.svg" alt="" width={40} height={32} className="h-7 w-auto" priority />
            <span className="font-display text-2xl leading-none tracking-[-0.192px] sm:text-[32px]">Hawke</span>
          </button>
          <span className="-translate-y-1 rounded-full bg-stroke-soft-200 px-2 py-0.5 text-[11px] font-medium uppercase leading-3 tracking-[0.22px] text-faded-dark">
            Alpha
          </span>
        </div>
        <div className={gutter} />
      </header>

      {/* Hero — centred error card with filler panels above/below on xl. */}
      <section className="flex min-h-0 flex-1 gap-px">
        <div className={gutter} />
        <div className="flex w-full flex-col justify-center gap-px xl:w-[374px] xl:flex-none xl:justify-start">
          <div className={cn(panel, 'hidden flex-1 xl:block')} />
          <div className={cn(panel, 'flex flex-col items-center justify-center gap-6 p-8')}>
            <div className="flex flex-col items-center gap-4 text-center">
              <h1 className="font-display text-[32px] font-bold leading-[1.1] tracking-[-0.48px] text-brand-base">
                We couldn&apos;t complete<br />your analysis
              </h1>
              <p className="max-w-[310px] text-base leading-6 tracking-[-0.176px] text-text-sub-600">
                Something interrupted the process before we could finish.
              </p>
            </div>

            <div className="flex w-full max-w-[310px] flex-col items-center gap-4">
              {/* Code + reason */}
              <div className="flex w-full items-center rounded-[10px] border border-stroke-soft-200 bg-bg-weak-50 p-4 shadow-[0px_1px_1px_rgba(10,13,20,0.03)]">
                <div className="text-sm leading-5 tracking-[-0.084px] text-text-sub-600">
                  <p><span className="font-medium text-text-strong-950">Error Code: </span>{num}</p>
                  <p><span className="font-medium text-text-strong-950">Reason: </span>{reason}</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex w-full gap-2">
                <button
                  type="button"
                  onClick={onReset}
                  className="flex flex-1 items-center justify-center overflow-hidden whitespace-nowrap rounded-[10px] bg-brand-lighter p-2.5 text-sm font-medium text-brand-base transition-[filter] hover:brightness-95"
                >
                  Back to homepage
                </button>
                <button
                  type="button"
                  onClick={onRetry ?? onReset}
                  className="flex flex-1 items-center justify-center overflow-hidden whitespace-nowrap rounded-[10px] bg-brand-base p-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-dark"
                >
                  Re-Try
                </button>
              </div>
            </div>
          </div>
          <div className={cn(panel, 'hidden flex-1 xl:block')} />
        </div>
        <div className={gutter} />
      </section>
    </main>
  );
}
