import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One label and value in a `<dl>` of a review or detail screen (client area and admin panel). */
export function DetailField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
