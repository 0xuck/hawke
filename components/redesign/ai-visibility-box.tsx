import { cn } from '@/lib/utils';
import { DonutGraph } from './donut-graph';
import { SuggestionItem, type SuggestionPriority } from './suggestion-item';

export interface AiSignalView {
  heading: string;
  suggestions: { priority: SuggestionPriority; text: string }[];
}

interface AiVisibilityBoxProps {
  /** Headline AI visibility score (0-100). */
  score: number;
  summary: string;
  signals: AiSignalView[];
  className?: string;
}

/**
 * AI Readability Performance — Figma node 199711:1311. A headline donut + a narrative
 * summary, then each of the five AI-visibility signals as a heading with its own
 * priority-tagged suggestions directly beneath it.
 */
export function AiVisibilityBox({ score, summary, signals, className }: AiVisibilityBoxProps) {
  return (
    <div className={cn('flex items-start gap-8 rounded-2xl bg-bg-panel p-8', className)}>
      <DonutGraph value={score} className="shrink-0" />

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-2xl font-bold tracking-[-0.36px] text-text-strong-950">
            AI Readability Performance
          </h3>
          <p className="text-base leading-6 tracking-[-0.176px] text-text-strong-950">{summary}</p>
        </div>

        {signals.map((sig) => (
          <div key={sig.heading} className="flex flex-col gap-3">
            <h4 className="font-display text-lg font-bold tracking-[-0.27px] text-text-strong-950">{sig.heading}</h4>
            {sig.suggestions.length > 0 ? (
              <div className="flex w-full flex-col gap-1.5">
                {sig.suggestions.map((s, i) => (
                  <SuggestionItem key={i} priority={s.priority}>
                    {s.text}
                  </SuggestionItem>
                ))}
              </div>
            ) : (
              <p className="text-base leading-6 tracking-[-0.176px] text-text-soft-400">
                Strong — no fixes flagged.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
