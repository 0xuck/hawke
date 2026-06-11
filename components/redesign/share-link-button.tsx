'use client';

import { Link } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ShareLinkButtonProps {
  onClick?: () => void;
  className?: string;
}

export function ShareLinkButton({ onClick, className }: ShareLinkButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-[10px] p-[10px]',
        'text-sm font-medium leading-5 tracking-[-0.084px] text-white',
        'bg-brand-base outline-none transition-colors',
        'hover:bg-brand-dark',
        'focus-visible:shadow-[0px_0px_0px_2px_#fff,0px_0px_0px_4px_rgba(255,53,0,0.16)]',
        className,
      )}
    >
      Share Link
      <Link className="size-5" aria-hidden />
    </button>
  );
}
