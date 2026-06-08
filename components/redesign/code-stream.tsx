'use client';

import { useEffect, useRef } from 'react';

/**
 * Decorative binary field for the welcome hero. The grid stays fixed; individual 0/1
 * bits flip at random. Each bit flashes the brand colour the instant it changes, then
 * eases back to its original grey. A round alpha-mask vignette fades the field to
 * transparent before every edge so it never clips on a hard line. Decorative only.
 */

const ROWS = 30;
const GROUPS = 20; // groups of 4 bits per row
const FLIPS_PER_TICK = 7;
const TICK_MS = 73; // 3× faster than the previous calm cadence
const FADE_MS = 600; // brand → grey ease-back per bit

// Seeded PRNG (mulberry32) — the initial grid is deterministic so SSR and the first
// client render match (no hydration mismatch); the live flipping starts after mount.
function seededRows(seed: number): string[] {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rows: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    let line = '';
    for (let g = 0; g < GROUPS; g++) {
      for (let k = 0; k < 4; k++) line += next() < 0.5 ? '0' : '1';
      if (g < GROUPS - 1) line += ' ';
    }
    rows.push(line);
  }
  return rows;
}

const INITIAL = seededRows(0x48_41_57_4b); // "HAWK"

const VIGNETTE =
  'radial-gradient(ellipse 48% 54% at 50% 50%, #000 0%, #000 32%, transparent 100%)';

export function CodeStream() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = ref.current;
    if (!root) return;
    const bits = Array.from(root.querySelectorAll<HTMLElement>('[data-bit]'));
    if (!bits.length) return;

    const id = setInterval(() => {
      for (let i = 0; i < FLIPS_PER_TICK; i++) {
        const el = bits[(Math.random() * bits.length) | 0];
        el.textContent = el.textContent === '0' ? '1' : '0';
        // Flash to brand instantly (no transition)…
        el.style.transition = 'none';
        el.style.color = 'var(--color-brand-base)';
        // …then ease back to the inherited grey on the next frame.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            el.style.transition = `color ${FADE_MS}ms ease-out`;
            el.style.color = '';
          }),
        );
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{ maskImage: VIGNETTE, WebkitMaskImage: VIGNETTE }}
      >
        <div
          ref={ref}
          className="whitespace-nowrap font-code text-[10px] leading-4 tracking-[0.04em] text-text-disabled-300"
        >
          {INITIAL.map((line, r) => (
            <div key={r}>
              {Array.from(line).map((ch, c) =>
                ch === ' ' ? (
                  <span key={c}>{' '}</span>
                ) : (
                  <span key={c} data-bit>
                    {ch}
                  </span>
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
