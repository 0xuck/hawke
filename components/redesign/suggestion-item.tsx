import { cn } from '@/lib/utils';

/** Maps to the pipeline's finding priorities. */
export type SuggestionPriority = 'critical' | 'important' | 'improvement';

// Figma "States": a target dot — a pale halo with a solid centre, per priority.
const DOT: Record<SuggestionPriority, { halo: string; core: string }> = {
  critical: { halo: 'bg-error-light', core: 'bg-error-base' },
  important: { halo: 'bg-warning-light', core: 'bg-brand-base' },
  improvement: { halo: 'bg-info-light', core: 'bg-info-base' },
};

export function SuggestionDot({ priority }: { priority: SuggestionPriority }) {
  const d = DOT[priority];
  return (
    <span className={cn('mt-1 flex size-4 shrink-0 items-center justify-center rounded-full', d.halo)} aria-hidden>
      <span className={cn('size-2.5 rounded-full', d.core)} />
    </span>
  );
}

/**
 * One suggestion row — Figma "Critical / Important / Optional" states. A priority dot
 * (critical=red, important=brand, optional/improvement=blue) + the suggestion text.
 */
export function SuggestionItem({
  priority,
  children,
  className,
}: {
  priority: SuggestionPriority;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex w-full items-start gap-2', className)}>
      <SuggestionDot priority={priority} />
      <p className="min-w-0 flex-1 text-base leading-6 tracking-[-0.176px] text-text-strong-950">{children}</p>
    </div>
  );
}
