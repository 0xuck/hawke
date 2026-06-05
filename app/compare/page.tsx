'use client';

// EXPERIMENTAL (section-boundary harness) — temporary comparison page.
// Compares 3 section-boundary methods. Remove once a method is chosen.

import { useState, type CSSProperties } from 'react';
import { computeCropStyle, isValidRegion, type Region } from '@/lib/client/crop';

interface SectionMethods {
  name: string;
  block_start: number | null;
  block_end: number | null;
  regionGeometry: Region | null;
  regionVision: Region | null;
}
interface Experiment {
  formatScreenshotUrl: string;
  formatW: number;
  formatH: number;
  actionScreenshotUrl: string;
  actionW: number;
  actionH: number;
  sections: SectionMethods[];
}

const METHODS = [
  { key: 'M1', label: 'M1 · geometry / format SS', color: '#2563eb' },
  { key: 'M2', label: 'M2 · vision / format SS', color: '#16a34a' },
  { key: 'M3', label: 'M3 · geometry / action SS', color: '#db2777' },
] as const;

function Crop({ url, region, aspect }: { url: string; region: Region | null; aspect: number }) {
  if (!url || !aspect || !isValidRegion(region)) {
    return <div className="flex h-24 items-center justify-center rounded border border-dashed border-neutral-300 text-xs text-neutral-400">no region</div>;
  }
  const { paddingTop, backgroundPositionY } = computeCropStyle(region, aspect);
  return (
    <div className="w-full overflow-hidden rounded border border-neutral-200" style={{ maxHeight: 260 }}>
      <div
        role="img"
        aria-label="section crop"
        style={{
          width: '100%',
          paddingTop,
          backgroundImage: `url("${url}")`,
          backgroundSize: '100% auto',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: `0 ${backgroundPositionY}`,
        }}
      />
    </div>
  );
}

function Overlay({ url, aspect, lines, title }: {
  url: string; aspect: number; title: string;
  lines: { frac: number; color: string }[];
}) {
  if (!url || !aspect) return <div className="text-xs text-neutral-400">no screenshot</div>;
  return (
    <div className="flex-1">
      <div className="mb-1 text-xs font-medium text-neutral-600">{title}</div>
      <div className="relative w-full overflow-hidden rounded border border-neutral-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={title} className="block w-full" />
        {lines.map((l, i) => (
          <div
            key={i}
            style={{ position: 'absolute', left: 0, right: 0, top: `${l.frac * 100}%`, borderTop: `1px solid ${l.color}` } as CSSProperties}
          />
        ))}
      </div>
    </div>
  );
}

export default function ComparePage() {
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
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  const formatAspect = data && data.formatW ? data.formatH / data.formatW : 0;
  const actionAspect = data && data.actionW ? data.actionH / data.actionW : 0;

  // Boundary lines: M1+M2 on the format SS, M3 on the action SS.
  const formatLines = data
    ? data.sections.flatMap((s) => [
        ...(isValidRegion(s.regionGeometry) ? [{ frac: s.regionGeometry.top, color: METHODS[0].color }, { frac: s.regionGeometry.bottom, color: METHODS[0].color }] : []),
        ...(isValidRegion(s.regionVision) ? [{ frac: s.regionVision.top, color: METHODS[1].color }, { frac: s.regionVision.bottom, color: METHODS[1].color }] : []),
      ])
    : [];
  const actionLines = data
    ? data.sections.flatMap((s) => (isValidRegion(s.regionGeometry) ? [{ frac: s.regionGeometry.top, color: METHODS[2].color }, { frac: s.regionGeometry.bottom, color: METHODS[2].color }] : []))
    : [];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-6 py-10">
      <div className="rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Temporary comparison harness — section-boundary methods M1/M2/M3.
      </div>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Section boundary comparison</h1>
        <p className="text-sm text-neutral-500">Enter a job id (folder under data/jobs) that has a sections-experiment.json.</p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(e) => { e.preventDefault(); if (job.trim()) load(job.trim()); }}
      >
        <input
          value={job}
          onChange={(e) => setJob(e.target.value)}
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
            <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-neutral-500">Boundary overlay</h2>
            <div className="flex gap-6">
              <Overlay url={data.formatScreenshotUrl} aspect={formatAspect} title="format SS — M1 (blue) + M2 (green)" lines={formatLines} />
              <Overlay url={data.actionScreenshotUrl} aspect={actionAspect} title="action SS — M3 (pink)" lines={actionLines} />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-neutral-500">Per-section crops</h2>
            <div className="flex flex-col gap-4">
              {data.sections.map((s, i) => (
                <div key={`${s.name}-${i}`} className="rounded border border-neutral-200 p-3">
                  <div className="mb-2 text-sm font-semibold">
                    {s.name}
                    <span className="ml-2 text-xs font-normal text-neutral-400">blocks {s.block_start ?? '–'}…{s.block_end ?? '–'}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <div className="mb-1 text-xs" style={{ color: METHODS[0].color }}>{METHODS[0].label}</div>
                      <Crop url={data.formatScreenshotUrl} region={s.regionGeometry} aspect={formatAspect} />
                    </div>
                    <div>
                      <div className="mb-1 text-xs" style={{ color: METHODS[1].color }}>{METHODS[1].label}</div>
                      <Crop url={data.formatScreenshotUrl} region={s.regionVision} aspect={formatAspect} />
                    </div>
                    <div>
                      <div className="mb-1 text-xs" style={{ color: METHODS[2].color }}>{METHODS[2].label}</div>
                      <Crop url={data.actionScreenshotUrl} region={s.regionGeometry} aspect={actionAspect} />
                    </div>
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
