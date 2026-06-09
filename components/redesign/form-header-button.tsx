'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

type FormHeaderButtonProps = React.ComponentProps<'button'> & {
  /** Open state — the chevron points up when open, down when closed (300ms flip). */
  open?: boolean;
};

/**
 * Square brand toggle button — Figma "Form Header Buttons" (node 199692:801). The
 * dropdown trigger: a chevron that rotates between down (collapsed) and up (expanded).
 */
export function FormHeaderButton({ open = false, className, type = 'button', ...props }: FormHeaderButtonProps) {
  return (
    <button
      type={type}
      aria-expanded={open}
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] text-white outline-none',
        'bg-brand-base transition-colors hover:bg-brand-dark',
        'focus-visible:shadow-[0px_0px_0px_2px_#fff,0px_0px_0px_4px_rgba(255,53,0,0.16)]',
        className,
      )}
      {...props}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden
        className={cn('transition-transform duration-300 ease-out', open && '-rotate-180')}
      >
        <path d="M7 10l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
