'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

interface LinkInputProps extends Omit<React.ComponentProps<'input'>, 'prefix'> {
  /** Leading protocol/segment shown before the input. */
  prefix?: string;
  /** Renders the error state (red border + red focus ring). */
  error?: boolean;
  /** Classes for the outer field wrapper (the bordered box). */
  containerClassName?: string;
}

/**
 * Link/URL input — Figma "Link Input" (node 199692:742).
 * States are interaction-driven, not props: hover & focus come from CSS
 * (:hover / :focus-within), "filled" from the value (:placeholder-shown), and
 * error from the `error` prop. Faithful to the AlignUI tokens in globals.css.
 */
export function LinkInput({
  prefix = 'https://',
  error = false,
  className,
  containerClassName,
  placeholder = 'www.example.com',
  ...props
}: LinkInputProps) {
  return (
    <div
      data-error={error || undefined}
      className={cn(
        'group flex w-full items-stretch overflow-hidden rounded-[10px] border bg-bg-white-0 transition-shadow',
        // default
        'border-stroke-soft-200 shadow-[0px_1px_2px_0px_rgba(10,13,20,0.03)]',
        // hover (no shadow)
        'hover:shadow-none',
        // focus
        'focus-within:border-stroke-strong-950 focus-within:shadow-[0px_0px_0px_2px_#fff,0px_0px_0px_4px_rgba(153,160,174,0.16)]',
        // error (wins over focus via source order)
        'data-[error]:border-error-base data-[error]:shadow-[0px_0px_0px_2px_#fff,0px_0px_0px_4px_rgba(251,55,72,0.1)]',
        containerClassName,
      )}
    >
      <span
        className={cn(
          'flex items-center px-3 py-2.5 text-sm leading-5 tracking-[-0.084px] whitespace-nowrap select-none',
          // soft by default; darker once focused or filled
          'text-text-soft-400',
          'group-focus-within:text-text-sub-600',
          'group-has-[input:not(:placeholder-shown)]:text-text-sub-600',
        )}
      >
        {prefix}
      </span>
      <input
        placeholder={placeholder}
        className={cn(
          'min-w-0 flex-1 border-l border-stroke-soft-200 px-3 pr-2.5 py-2.5',
          'text-sm leading-5 tracking-[-0.084px] text-text-strong-950 outline-none',
          'placeholder:text-text-soft-400',
          // bg: white → weak on hover → white again on focus
          'bg-bg-white-0 group-hover:bg-bg-weak-50 group-focus-within:bg-bg-white-0',
          className,
        )}
        {...props}
      />
    </div>
  );
}
