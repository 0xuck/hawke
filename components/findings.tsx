import type { FindingT } from '@/lib/schemas/report';
import { Badge } from '@/components/ui/badge';

const VARIANT: Record<FindingT['priority'], string> = {
  critical:   'bg-red-100 text-red-800 border-red-200',
  important:  'bg-amber-100 text-amber-800 border-amber-200',
  improvement:'bg-blue-50 text-blue-700 border-blue-200',
};

export function Findings({ items }: { items: FindingT[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((f, i) => (
        <li key={i} className="flex items-start gap-3 text-sm">
          <Badge className={VARIANT[f.priority]}>{f.priority}</Badge>
          <span>{f.text}</span>
        </li>
      ))}
    </ul>
  );
}
