import { cn } from '@/lib/utils';

interface DonutGraphProps {
  /** Score 0-100. */
  value: number;
  /** Diameter in px. */
  size?: number;
  /** Ring thickness in px (defaults to ~3px at size 90). */
  thickness?: number;
  /** Optional caption below the ring (e.g. "Overall", "UX"). */
  label?: string;
  className?: string;
}

/**
 * Donut score ring — Figma "Donut Graph" (node 199683:123268). A grey track with a
 * brand-coloured arc for the value (starting at the top), and the number centred in
 * Sansation. Drawn with SVG so it works for any 0-100 value, at any size.
 */
export function DonutGraph({ value, size = 90, thickness, label, className }: DonutGraphProps) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const stroke = thickness ?? Math.max(2, Math.round(size * 0.033));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const arc = (c * v) / 100;

  return (
    <div className={cn('inline-flex flex-col items-center gap-1.5', className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="block"
          style={{ transform: 'scaleX(-1) rotate(-90deg)', transformOrigin: 'center' }}
        >
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-bg-page)" strokeWidth={stroke} />
          {v > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="var(--color-brand-base)"
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${arc} ${c}`}
            />
          )}
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center font-display font-bold tabular-nums text-text-strong-950"
          style={{ fontSize: Math.round(size * 0.27), letterSpacing: '-0.36px' }}
        >
          {v}
        </span>
      </div>
      {label && (
        <span className="font-display text-text-soft-400" style={{ fontSize: Math.round(size * 0.133) }}>
          {label}
        </span>
      )}
    </div>
  );
}
