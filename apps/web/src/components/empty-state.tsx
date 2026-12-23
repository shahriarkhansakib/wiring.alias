import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: LucideIcon;
  /** Already translated by the screen, for example "No briefs yet". */
  title: string;
  description: string;
  descriptionId?: string;
  /** An optional next step, usually one `Button` or link styled as one. */
  action?: ReactNode;
};

/**
 * What a list or detail screen shows when there is nothing to show yet: a calm card with an icon
 * tile, a short title, one sentence and, when there is one, the next action.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  descriptionId,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex max-w-sm flex-col gap-1.5">
        <p className="text-base font-semibold text-card-foreground">{title}</p>
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {action ? <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}
