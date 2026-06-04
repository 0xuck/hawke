'use client';

interface Props { url?: string; title?: string; }

export function ScreenshotPreview({ url, title }: Props) {
  if (!url) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-neutral-200 shadow-sm">
      {title && (
        <div className="border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">{title}</div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- external Firecrawl CDN screenshot, not a static asset */}
      <img src={url} alt="Page screenshot" className="block max-h-96 w-full object-cover object-top" />
    </div>
  );
}
