import { clsx } from 'clsx';

interface Props {
  value: number | null;
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

function colorClass(value: number | null): string {
  if (value == null) return 'border-neutral-200 text-neutral-400';
  if (value >= 90) return 'border-emerald-500 text-emerald-700 bg-emerald-50';
  if (value >= 70) return 'border-green-500 text-green-700 bg-green-50';
  if (value >= 50) return 'border-amber-500 text-amber-700 bg-amber-50';
  if (value >= 30) return 'border-orange-500 text-orange-700 bg-orange-50';
  return 'border-red-500 text-red-700 bg-red-50';
}

const SIZE_CLASS = {
  sm: { ring: 'h-8 w-8 text-sm', label: 'text-xs', subtext: 'text-[10px]' },
  md: { ring: 'h-12 w-12 text-base', label: 'text-xs', subtext: 'text-[10px]' },
  lg: { ring: 'h-16 w-16 text-2xl', label: 'text-sm', subtext: 'text-xs' },
  xl: { ring: 'h-24 w-24 text-4xl', label: 'text-sm', subtext: 'text-xs' },
};

export function ScoreBadge({ value, label, size = 'md' }: Props) {
  const sz = SIZE_CLASS[size];
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={clsx(
          'flex items-center justify-center rounded-full border-2 font-semibold tabular-nums',
          sz.ring,
          colorClass(value),
        )}
      >
        {value ?? '–'}
      </div>
      {label && <div className={clsx('text-neutral-600', sz.label)}>{label}</div>}
      {value != null && <div className={clsx('text-neutral-400', sz.subtext)}>/100</div>}
    </div>
  );
}
