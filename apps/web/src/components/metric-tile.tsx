import { HelpCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/**
 * One campaign number: a label and its value in `tabular-nums`, so tiles in a grid line up. The
 * screen formats the value (a count, a percentage, or `<Money>`) and passes it already
 * translated; a value that can't be worked out yet is passed as a dash. Optional `hint` adds a
 * plain-language tooltip explaining the metric.
 */
export function MetricTile({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <Card size="sm" className={cn('px-3', className)}>
      <dl className="flex flex-col gap-1">
        {hint ? (
          <dt className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>{label}</span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={hint}
                  className="inline-flex rounded-full text-muted-foreground/80 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <HelpCircle aria-hidden="true" className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-56">{hint}</TooltipContent>
            </Tooltip>
          </dt>
        ) : (
          <dt className="text-xs text-muted-foreground">{label}</dt>
        )}
        <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      </dl>
    </Card>
  );
}
