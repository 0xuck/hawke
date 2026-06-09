'use client';

import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { DonutGraph } from './donut-graph';
import { FormHeaderButton } from './form-header-button';

interface DropdownProps {
  /** Header title (brand-coloured). For H1 you can pass a node to colour part of it. */
  title: React.ReactNode;
  /** H2 supporting description under the title. */
  description?: string;
  /** Optional donut score shown left of the title. */
  score?: number;
  /** Title size: h1 (section) or h2 (sub-section). */
  level?: 'h1' | 'h2';
  defaultOpen?: boolean;
  /** Collapsible body (e.g. OutputBoxes). */
  children: React.ReactNode;
  className?: string;
}

/**
 * Collapsible section — Figma "Form Header" + dropdown (node 199683:493). A gradient
 * header (panel → brand tint) with an optional donut, title, description, and the
 * chevron toggle; the body reveals/hides over 300ms. Keeps the form compact: only the
 * open section takes space.
 */
export function Dropdown({ title, description, score, level = 'h1', defaultOpen = false, children, className }: DropdownProps) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();

  return (
    <div className={cn('flex flex-col gap-px', className)}>
      {/* The whole header is a click target; the inner button stays the keyboard-accessible
          control (stops propagation so a button click doesn't double-toggle via the header). */}
      <div
        className={cn(
          'flex cursor-pointer select-none items-center gap-8 rounded-2xl p-6 sm:p-8',
          level === 'h1' && 'max-h-[154px] overflow-hidden',
        )}
        style={{ background: 'linear-gradient(to right, var(--color-bg-panel), var(--color-brand-lighter))' }}
        onClick={() => setOpen((o) => !o)}
      >
        {score != null && <DonutGraph value={score} className="shrink-0" />}
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <h2
            className={cn(
              'font-display font-bold text-brand-base',
              level === 'h1' ? 'text-[28px] tracking-[-0.48px] sm:text-[32px]' : 'text-[24px] tracking-[-0.42px] sm:text-[28px]',
            )}
          >
            {title}
          </h2>
          {description && (
            <p className="text-base leading-6 tracking-[-0.176px] text-text-strong-950">{description}</p>
          )}
        </div>
        <FormHeaderButton
          open={open}
          aria-controls={bodyId}
          onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        />
      </div>

      <div
        id={bodyId}
        className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-out',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-px pt-px">{children}</div>
        </div>
      </div>
    </div>
  );
}
