/**
 * Decorative animated background for the welcome hero — a field of binary that streams
 * upward in DM Mono and fades into the panel via a round vignette, so it never ends on a
 * hard edge and the input + button stay legible at the centre. Purely decorative.
 */

// Seeded PRNG (mulberry32) so the "random" binary is identical on server and client
// (no hydration mismatch) while still looking varied line-to-line.
function makeBinaryLines(count: number, groupsPerLine: number, seed: number): string[] {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const group = () =>
    Array.from({ length: 4 }, () => (next() < 0.5 ? '0' : '1')).join('');
  return Array.from({ length: count }, () =>
    Array.from({ length: groupsPerLine }, group).join(' '),
  );
}

const LINES = makeBinaryLines(28, 18, 0x48_41_57_4b); // "HAWK"

// Round vignette as an alpha mask on the binary itself: it fades to fully transparent
// before the panel edges, so the field reads as a soft circle and never clips on a hard
// line — in any direction — regardless of the overflow box.
const VIGNETTE =
  'radial-gradient(ellipse 48% 54% at 50% 50%, #000 0%, #000 32%, transparent 100%)';

export function CodeStream() {
  const doubled = [...LINES, ...LINES];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ maskImage: VIGNETTE, WebkitMaskImage: VIGNETTE }}
      >
        <div className="absolute inset-x-0 top-0 flex justify-center">
          <div className="flex animate-[hawke-stream_42s_linear_infinite] flex-col gap-[7px] whitespace-nowrap font-code text-[10px] leading-4 tracking-[0.04em] text-text-disabled-300 motion-reduce:animate-none">
            {doubled.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
