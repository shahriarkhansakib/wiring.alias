import { Check } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export type StepState = 'complete' | 'current' | 'upcoming';
/** One step: its label (already translated by the screen), state, and optional link or click action. */
export type Step = {
  label: string;
  state: StepState;
  href?: string;
  onClick?: () => void;
  /** Highlights this step as the currently inspected in-place section (e.g. Admin Campaign). */
  selected?: boolean;
};

/**
 * The client's journey progress as an ordered list of connected steps: a vertical timeline below
 * `sm`, a horizontal track with the labels under the markers from `sm` up.
 *
 * - Complete: a filled neutral marker with a check, and a solid connector to the next step.
 * - Current: an amber-ringed marker (amber marks the selected item) and `aria-current="step"`.
 * - Upcoming: an outlined marker with the step number and muted text.
 *
 * Complete steps also say "completed" to screen readers, so the state never relies on colour.
 */
export function Stepper({ steps }: { steps: Step[] }) {
  const t = useTranslations('stepper');

  return (
    <ol className="flex flex-col sm:flex-row">
      {steps.map(({ label, state, href, onClick, selected }, index) => {
        const isLast = index === steps.length - 1;
        const linkClickable = Boolean(href) && (state !== 'upcoming' || selected);
        const buttonClickable = Boolean(onClick);
        const interactive = linkClickable || buttonClickable;
        const isHighlighted = selected ?? state === 'current';
        const markerAndLabel = (
          <>
            <span
              aria-hidden="true"
              className={cn(
                'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums transition-colors',
                state === 'complete' && 'border-foreground bg-foreground text-background',
                state === 'current' &&
                  'border-2 border-primary bg-background text-foreground ring-4 ring-primary/15',
                state === 'upcoming' && 'border-input bg-background text-muted-foreground',
                isHighlighted && 'border-2 border-primary ring-4 ring-primary/20',
                interactive && 'group-hover:border-primary',
              )}
            >
              {state === 'complete' ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span
              className={cn(
                'pt-1 text-sm leading-snug sm:max-w-28 sm:pt-0 sm:text-xs',
                state === 'upcoming' && 'text-muted-foreground',
                state === 'complete' && 'text-foreground',
                isHighlighted && 'font-semibold text-foreground',
                interactive && 'group-hover:underline group-hover:underline-offset-4',
              )}
            >
              {label}
              {state === 'complete' ? <span className="sr-only"> {t('completed')}</span> : null}
            </span>
          </>
        );
        return (
          <li
            // Steps never reorder, and two steps may share a label, so the position is the key.
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed, ordered list of steps.
            key={index}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
            className="relative flex min-w-0 gap-3 pb-6 last:pb-0 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:pb-0 sm:text-center"
          >
            {isLast ? null : (
              <span
                aria-hidden="true"
                className={cn(
                  // Vertical connector below the marker (mobile), horizontal to the next marker (sm+).
                  'absolute top-8 bottom-0 left-3.5 w-px sm:top-3.5 sm:bottom-auto sm:left-1/2 sm:h-px sm:w-full',
                  state === 'complete' ? 'bg-foreground' : 'bg-border',
                )}
              />
            )}
            {buttonClickable && onClick ? (
              <button
                type="button"
                aria-pressed={selected}
                onClick={onClick}
                className="group flex min-w-0 cursor-pointer items-start gap-3 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-col sm:items-center sm:gap-2 sm:text-center"
              >
                {markerAndLabel}
              </button>
            ) : linkClickable && href ? (
              <Link
                href={href}
                className="group flex min-w-0 items-start gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-col sm:items-center sm:gap-2"
              >
                {markerAndLabel}
              </Link>
            ) : (
              markerAndLabel
            )}
          </li>
        );
      })}
    </ol>
  );
}
