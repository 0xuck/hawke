'use client';

import { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface CopyToastProps {
  show: boolean;
  onHide: () => void;
}

export function CopyToast({ show, onHide }: CopyToastProps) {
  useEffect(() => {
    if (!show) return;
    const id = setTimeout(onHide, 2000);
    return () => clearTimeout(id);
  }, [show, onHide]);

  return (
    <div
      className="fixed inset-x-0 top-6 z-50 flex justify-center pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        className={[
          'flex items-center gap-2 rounded-full border border-stroke-soft-200 bg-white',
          'pl-2 pr-5 py-2 shadow-[0_16px_32px_-12px_rgba(14,18,27,0.1)]',
          'transition-all duration-300',
          show ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0',
        ].join(' ')}
      >
        <CheckCircle2 className="size-4 text-emerald-500 fill-emerald-500 [&_circle]:fill-emerald-500 [&_path]:fill-white" aria-hidden />
        <span className="text-xs font-normal leading-4 tracking-[-0.084px] text-text-strong-950">
          Link copied!
        </span>
      </div>
    </div>
  );
}
