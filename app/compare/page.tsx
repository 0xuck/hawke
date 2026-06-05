'use client';

// EXPERIMENTAL (section-boundary harness) — temporary comparison page.
// Compares section-boundary methods on REAL server-side crops. Remove once chosen.

import { useState, type CSSProperties } from 'react';
import { isValidRegion, type Region } from '@/lib/client/crop';

interface SectionMethods {
  name: string;
  block_start: number | null;
  block_end: number | null;
  regionGeometry: Region | null;
  regionVision: Region | null;
  regionPixel: Region | null;
}
interface Experiment {
  formatScreenshotUrl: string;
  formatW: number;
  formatH: number;
  sections: SectionMethods[];
}

const METHODS = [
  { key: 'geometry', label: 'M1 · DOM geometry', color: '#2563eb', pick: (s: SectionMethods) => s.regionGeometry },
  { key: 'vision', label: 'M2 · vision (fraction)', color: '#16a34a', pick: (s: SectionMethods) => s.regionVision },
  { key: 'pixel', label: 'M4 · AI pixel band', color: '#f59e0b', pick: (s: SectionMethods) => s.regionPixel },
] as const;

function Overlay({ url, lines }: { url: string; lines: { frac: number; color: string }[] }) {
  if (!url) return <div className="text-xs text-neutral-400">no screenshot</div>;
  return (
    <div className="relative w-full max-w-md overflow-hidden rounded border border-neutral-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="full page" className="block w-full" />
      {lines.map((l, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: `${l.frac * 100}%`, borderTop: `1px solid ${l.color}` } as CSSProperties} />
      ))}
    </div>
  );
}

export default function ComparePage() {
  const [jobInput, setJobInput] = useState('');
  const [job, setJob] = useState('');
  const [data, setData] = useState<Experiment | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function load(id: string) {
    setError(''); setData(null); setLoading(true);
    try {
      const res = await fetch(`/api/experiment?job=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? 'failed'); return; }
      setData(json as Experiment);
      setJob(id);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  const overlayLines = data
    ? data.sections.flatMap((s) =>
        METHODS.flatMap((m) => {
          const r = m.pick(s);
          return isValidRegion(r) ? [{ frac: r.top, color: m.color }, { frac: r.bottom, color: m.color }] : [];
        }),
      )
    : [];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-6 py-10">
      <div className="rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Temporary comparison harness — section-boundary methods (real crops).
      </div>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Section boundary comparison</h1>
        <p className="text-sm text-neutral-500">Enter a job id (folder under data/jobs) that has a sections-experiment.json.</p>
      </header>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (jobInput.trim()) load(jobInput.trim()); }}>
        <input
          value={jobInput}
          onChange={(e) => setJobInput(e.target.value)}
          placeholder="2026-06-05T...stripe-com"
          className="w-full max-w-xl rounded border border-neutral-300 px-3 py-1.5 text-sm"
        />
        <button type="submit" className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Load</button>
      </form>

      {loading && <p className="text-sm text-neutral-500">Loading…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {data && (
        <>
          <div className="flex flex-wrap gap-4 text-xs">
            {METHODS.map((m) => (
              <span key={m.key} className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm" style={{ background: m.color }} /> {m.label}
              </span>
            ))}
          </div>

          <section>
            <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-neutral-500">Boundary overlay (content-capped SS)</h2>
            <Overlay url={`/api/section-image?job=${encodeURIComponent(job)}&method=full`} lines={overlayLines} />
          </section>

          <section>
            <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-neutral-500">Per-section real crops</h2>
            <div className="flex flex-col gap-4">
              {data.sections.map((s, i) => (
                <div key={`${s.name}-${i}`} className="rounded border border-neutral-200 p-3">
                  <div className="mb-2 text-sm font-semibold">
                    {s.name}
                    <span className="ml-2 text-xs font-normal text-neutral-400">blocks {s.block_start ?? '–'}…{s.block_end ?? '–'}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {METHODS.map((m) => {
                      const r = m.pick(s);
                      return (
                        <div key={m.key}>
                          <div className="mb-1 text-xs" style={{ color: m.color }}>
                            {m.label} {isValidRegion(r) ? `(${r.top.toFixed(2)}–${r.bottom.toFixed(2)})` : ''}
                          </div>
                          {isValidRegion(r) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/section-image?job=${encodeURIComponent(job)}&method=${m.key}&i=${i}`}
                              alt={`${s.name} ${m.key}`}
                              className="w-full rounded border border-neutral-200"
                            />
                          ) : (
                            <div className="flex h-20 items-center justify-center rounded border border-dashed border-neutral-300 text-xs text-neutral-400">no region</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
