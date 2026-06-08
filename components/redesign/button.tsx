'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

type ButtonProps = React.ComponentProps<'button'>;

/**
 * Primary CTA button — Figma "Buttons [1.1]" (node 199692:782).
 * States are interaction-driven: hover (:hover → primary-dark), focus
 * (:focus-visible → primary ring), disabled (disabled attr → weak bg + muted text).
 */
export function Button({ className, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex w-full items-center justify-center gap-1 rounded-[10px] p-2.5',
        'text-sm font-medium leading-5 tracking-[-0.084px] text-white',
        'bg-brand-base outline-none transition-colors',
        'hover:bg-brand-dark',
        'focus-visible:shadow-[0px_0px_0px_2px_#fff,0px_0px_0px_4px_rgba(255,53,0,0.16)]',
        'disabled:cursor-not-allowed disabled:bg-bg-weak-50 disabled:text-text-disabled-300 disabled:shadow-none',
        className,
      )}
      {...props}
    >
      <span className="px-1">{children}</span>
    </button>
  );
}
