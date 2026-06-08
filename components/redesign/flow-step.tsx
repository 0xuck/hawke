import { cn } from '@/lib/utils';

export interface FlowStepData {
  /** First word of the heading — rendered in the brand colour. */
  word: string;
  /** Remainder of the heading (no leading space). */
  rest: string;
  description: string;
}

/** The five pipeline stages, in order — mirrors scrape → parse → identity → content → uiux. */
export const FLOW_STEPS: FlowStepData[] = [
  {
    word: 'Scraping',
    rest: 'the page',
    description:
      "Fetching your page — capturing the screenshot, raw HTML, and metadata in a single pass. Lazy-loaded content gets a moment to settle so nothing's missed before analysis begins.",
  },
  {
    word: 'Extracting',
    rest: 'structure',
    description:
      'Parsing the markup into a clean structure. Heading hierarchy, contrast ratios, font and color consistency, button variants — the technical signals get measured, not guessed.',
  },
  {
    word: 'Identifying',
    rest: 'site type',
    description:
      "Reading what this page actually is and who it's for. The detected type sets the expectations everything else is judged against — a SaaS page and a portfolio don't play by the same rules.",
  },
  {
    word: 'Analyzing',
    rest: 'content',
    description:
      'Weighing the messaging against its goal. Value proposition clarity, headline strength, message hierarchy, and whether each section delivers what its type promises.',
  },
  {
    word: 'Evaluating',
    rest: 'design',
    description:
      'Scoring the visual layer — hierarchy, CTA clarity, whitespace, and consistency. Interactive elements are read as intentional, so nothing gets flagged that shouldn\'t be.',
  },
];

interface FlowStepProps extends FlowStepData {
  /** Inactive steps dim back (progress flow); active is the full-colour Figma state. */
  active?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * One stage of the scrape/analyze flow — Figma "Flow" (node 199675:555). Heading with a
 * brand-coloured leading word + a description. Becomes a button when `onClick` is given.
 */
export function FlowStep({ word, rest, description, active = true, onClick, className }: FlowStepProps) {
  const interactive = typeof onClick === 'function';
  const Comp = interactive ? 'button' : 'div';
  return (
    <Comp
      {...(interactive ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'flex w-full max-w-[536px] flex-col items-start gap-2.5 text-left transition-opacity duration-300',
        interactive && 'cursor-pointer',
        !active && 'opacity-40',
        className,
      )}
    >
      <h3 className="font-display text-[28px] font-bold leading-[1.1] tracking-[-0.48px] text-text-strong-950 sm:text-[32px]">
        <span className="text-brand-base">{word}</span> {rest}
      </h3>
      <p className="text-base leading-6 tracking-[-0.176px] text-text-sub-600">{description}</p>
    </Comp>
  );
}
