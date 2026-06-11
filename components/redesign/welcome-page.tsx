'use client';

import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { LinkInput } from './link-input';
import { Button } from './button';
import { CodeStream } from './code-stream';

const panel = 'bg-bg-panel rounded-2xl';
/** Decorative gutter panels — only on xl, where there's room beside the 1200px column. */
const gutter = cn(panel, 'hidden xl:block xl:flex-1');
/** The centred content column: full width below xl, fixed 1200 at xl. */
const column = 'flex w-full flex-col gap-px xl:w-[1200px] xl:flex-none';

/** Client-side gate: returns a normalized https URL, or null if the input isn't a
 * plausible domain/URL (so we only advance to loading on a valid URL). */
function normalizeUrlInput(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    if (!u.hostname.includes('.')) return null;
    return withProto;
  } catch {
    return null;
  }
}

const BENTO = [
  {
    title: 'Calibrated analysis',
    body: 'Detects your site type and scores it against the right expectations — not a generic checklist.',
  },
  {
    title: 'UI/UX + content scoring',
    body: 'Two dimensions, section by section. From visual hierarchy to value-proposition clarity.',
  },
  {
    title: 'Actionable fixes',
    body: 'No vague advice. Every finding comes with a prioritized, concrete recommendation.',
  },
];

export function WelcomePage({ onSubmit, onLogoClick }: { onSubmit?: (url: string) => void; onLogoClick?: () => void }) {
  const [url, setUrl] = useState('');
  const [invalid, setInvalid] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizeUrlInput(url);
    if (!normalized) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onSubmit?.(normalized);
  }

  return (
    <main className="flex min-h-screen flex-col gap-px bg-bg-page p-px font-sans text-text-strong-950">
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
          <span className="-translate-y-1 rounded-full bg-stroke-soft-200 px-2 py-0.5 text-[11px] font-medium uppercase leading-3 tracking-[0.22px] text-faded-dark">
            Alpha
          </span>
        </div>
        <div className={gutter} />
      </header>

      {/* Hero */}
      <section className="flex flex-1 gap-px">
        <div className={gutter} />
        <div className={cn(column, 'lg:flex-row')}>
          {/* Text */}
          <div className={cn(panel, 'flex flex-1 flex-col justify-center gap-5 p-8 lg:px-8 lg:py-6')}>
            <h1 className="font-display text-3xl font-bold leading-[1.1] tracking-[-0.75px] sm:text-4xl lg:text-[50px]">
              Know exactly<br />
              why your landing page<br />
              <span className="text-brand-base">isn&apos;t converting</span>
            </h1>
            <p className="max-w-xl text-base leading-6 tracking-[-0.176px] text-text-sub-600">
              Hawke analyzes any landing page on UI/UX and content quality — calibrated to your
              site&apos;s type, not a generic checklist. Get section-by-section scores and clear,
              actionable fixes in seconds.
            </p>
          </div>

          {/* CTA + animated code visual */}
          <div className={cn(panel, 'relative flex min-h-[420px] flex-1 flex-col items-center justify-center gap-2 overflow-hidden p-8')}>
            <CodeStream />
            <form onSubmit={handleSubmit} className="relative z-10 flex w-[300px] max-w-full flex-col gap-2">
              <LinkInput
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (invalid) setInvalid(false);
                }}
                error={invalid}
                aria-invalid={invalid}
                autoFocus
              />
              <Button type="submit">Learn now</Button>
            </form>
          </div>
        </div>
        <div className={gutter} />
      </section>

      {/* Bento */}
      <section className="flex shrink-0 gap-px">
        <div className={gutter} />
        <div className={cn(column, 'lg:flex-row')}>
          {BENTO.map((b) => (
            <div key={b.title} className={cn(panel, 'flex flex-1 flex-col gap-2 p-8')}>
              <h3 className="font-display text-base font-bold tracking-[-0.24px] text-brand-base">{b.title}</h3>
              <p className="text-sm leading-5 tracking-[-0.084px] text-text-sub-600">{b.body}</p>
            </div>
          ))}
        </div>
        <div className={gutter} />
      </section>
    </main>
  );
}
