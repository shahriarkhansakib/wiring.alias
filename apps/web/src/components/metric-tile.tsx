import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * One campaign number: a label and its value in `tabular-nums`, so tiles in a grid line up. The
 * screen formats the value (a count, a percentage, or `<Money>`) and passes it already
 * translated; a value that can't be worked out yet is passed as a dash.
 */
export function MetricTile({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <Card size="sm" className={cn('px-3', className)}>
      <dl className="flex flex-col gap-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      </dl>
    </Card>
  );
}
