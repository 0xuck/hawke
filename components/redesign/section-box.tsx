import { cn } from '@/lib/utils';
import { DonutGraph } from './donut-graph';
import { SuggestionItem, type SuggestionPriority } from './suggestion-item';

export interface BoxSuggestion {
  priority: SuggestionPriority;
  text: string;
}

interface SuggestionGroupProps {
  heading: string;
  items: BoxSuggestion[];
}

function SuggestionGroup({ heading, items }: SuggestionGroupProps) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <h4 className="font-display text-lg font-bold tracking-[-0.27px] text-text-strong-950">{heading}</h4>
      <div className="flex w-full flex-col gap-1.5">
        {items.map((s, i) => (
          <SuggestionItem key={i} priority={s.priority}>
            {s.text}
          </SuggestionItem>
        ))}
      </div>
    </div>
  );
}

interface SectionBoxProps {
  name: string;
  /** Section scores → Overall (avg) + UI + UX donut cluster. */
  overall: number;
  ui: number;
  ux: number;
  description?: string;
  uxSuggestions?: BoxSuggestion[];
  uiSuggestions?: BoxSuggestion[];
  className?: string;
}

/**
 * Section OutputBox — the "OutputBoxes 2" layout (Figma, desktop/orn.png): a donut
 * cluster (Overall + UI + UX) plus the section name, a description, and separate
 * "UX Suggestions" / "UI Suggestions" lists.
 */
export function SectionBox({ name, overall, ui, ux, description, uxSuggestions = [], uiSuggestions = [], className }: SectionBoxProps) {
  return (
    <div className={cn('flex items-start gap-8 rounded-2xl bg-bg-panel p-8', className)}>
      <div className="flex w-[90px] shrink-0 flex-col items-center gap-2">
        <DonutGraph value={overall} label="Overall" />
        <div className="flex w-full items-start justify-between">
          <DonutGraph value={ui} size={42} label="UI" />
          <DonutGraph value={ux} size={42} label="UX" />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-2xl font-bold tracking-[-0.36px] text-text-strong-950">{name}</h3>
          {description && (
            <p className="text-base leading-6 tracking-[-0.176px] text-text-strong-950">{description}</p>
          )}
        </div>
        <SuggestionGroup heading="UX Suggestions" items={uxSuggestions} />
        <SuggestionGroup heading="UI Suggestions" items={uiSuggestions} />
      </div>
    </div>
  );
}
