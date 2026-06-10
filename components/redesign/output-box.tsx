import { cn } from '@/lib/utils';
import { DonutGraph } from './donut-graph';
import { SuggestionItem, type SuggestionPriority } from './suggestion-item';

export interface OutputSuggestion {
  priority: SuggestionPriority;
  text: string;
}

interface OutputBoxProps {
  title: string;
  /** Overall score (the big ring). */
  overall: number;
  /** Optional UX / UI sub-scores → renders the donut cluster instead of a single ring. */
  ux?: number;
  ui?: number;
  /** Optional reasoning paragraph under the title (dimension boxes). */
  description?: string;
  /** Show a sub-heading above the list (dimension boxes). */
  suggestionsHeading?: boolean;
  /** Text of that sub-heading (e.g. "Top Findings"). Defaults to "Suggestions". */
  suggestionsTitle?: string;
  suggestions: OutputSuggestion[];
  className?: string;
}

/**
 * OutputBox — Figma "OutputBoxes" (nodes 199692:1289 / 199692:1291). A panel with a
 * donut (a single ring, or an Overall + UX/UI cluster) on the left and a titled block
 * — optional reasoning + a priority-tagged suggestion list — on the right. All content
 * is top-left aligned. Used full-width or in a 2-column grid.
 */
export function OutputBox({
  title,
  overall,
  ux,
  ui,
  description,
  suggestionsHeading,
  suggestionsTitle = 'Suggestions',
  suggestions,
  className,
}: OutputBoxProps) {
  const hasSub = ux != null || ui != null;
  return (
    <div className={cn('flex items-start gap-8 rounded-2xl bg-bg-panel p-8', className)}>
      <div className="flex w-[90px] shrink-0 flex-col items-center gap-2">
        <DonutGraph value={overall} label={hasSub ? 'Overall' : undefined} />
        {hasSub && (
          <div className="flex w-full items-start justify-between">
            {ux != null && <DonutGraph value={ux} size={42} label="UX" />}
            {ui != null && <DonutGraph value={ui} size={42} label="UI" />}
          </div>
        )}
      </div>

      <div className={cn('flex min-w-0 flex-1 flex-col', description ? 'gap-6' : 'gap-4')}>
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-2xl font-bold tracking-[-0.36px] text-text-strong-950">{title}</h3>
          {description && (
            <p className="text-base leading-6 tracking-[-0.176px] text-text-strong-950">{description}</p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {suggestionsHeading && (
            <h4 className="font-display text-lg font-bold tracking-[-0.27px] text-text-strong-950">{suggestionsTitle}</h4>
          )}
          <div className="flex w-full flex-col gap-1.5">
            {suggestions.map((s, i) => (
              <SuggestionItem key={i} priority={s.priority}>
                {s.text}
              </SuggestionItem>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
