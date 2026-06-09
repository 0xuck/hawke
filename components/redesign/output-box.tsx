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
  /** Optional UX / UI sub-scores (small rings under the overall). */
  ux?: number;
  ui?: number;
  suggestions: OutputSuggestion[];
  className?: string;
}

/**
 * OutputBox — Figma "OutputBoxes" (node 199692:1289). A panel with a donut cluster
 * (Overall + optional UX/UI) on the left and a titled list of priority suggestions on
 * the right. Used full-width or in a 2-column grid under a dimension header.
 */
export function OutputBox({ title, overall, ux, ui, suggestions, className }: OutputBoxProps) {
  const hasSub = ux != null || ui != null;
  return (
    <div className={cn('flex gap-8 rounded-2xl bg-bg-panel p-8', className)}>
      <div className="flex w-[90px] shrink-0 flex-col items-center gap-2">
        <DonutGraph value={overall} label="Overall" />
        {hasSub && (
          <div className="flex w-full items-start justify-between">
            {ux != null && <DonutGraph value={ux} size={42} label="UX" />}
            {ui != null && <DonutGraph value={ui} size={42} label="UI" />}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-4">
        <h3 className="font-display text-2xl font-bold tracking-[-0.36px] text-text-strong-950">{title}</h3>
        <div className="flex w-full flex-col gap-1.5">
          {suggestions.map((s, i) => (
            <SuggestionItem key={i} priority={s.priority}>
              {s.text}
            </SuggestionItem>
          ))}
        </div>
      </div>
    </div>
  );
}
