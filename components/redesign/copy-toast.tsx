'use client';

import { useEffect } from 'react';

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
        <span aria-hidden className="relative block size-4 shrink-0 overflow-hidden">
          <svg
            viewBox="0 0 12 12"
            fill="#1FC16B"
            fillRule="evenodd"
            xmlns="http://www.w3.org/2000/svg"
            className="absolute inset-[12.5%] block size-[75%]"
          >
            <path d="M6 12C2.6862 12 0 9.3138 0 6C0 2.6862 2.6862 0 6 0C9.3138 0 12 2.6862 12 6C12 9.3138 9.3138 12 6 12ZM5.4018 8.4L9.6438 4.1574L8.7954 3.309L5.4018 6.7032L3.7044 5.0058L2.856 5.8542L5.4018 8.4Z" />
          </svg>
        </span>
        <span className="text-xs font-normal leading-4 tracking-[-0.084px] text-text-strong-950">
          Link copied!
        </span>
      </div>
    </div>
  );
}
