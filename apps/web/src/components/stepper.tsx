import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export type StepState = 'complete' | 'current' | 'upcoming';
/** One step: its label (already translated by the screen) and where the journey is. */
export type Step = { label: string; state: StepState };

/**
 * The client's journey progress as an ordered list: vertical below `sm`, horizontal from `sm` up.
 * The current step has `aria-current="step"`; complete steps show a check and say "completed" to
 * screen readers, so the state never relies on colour.
 */
export function Stepper({ steps }: { steps: Step[] }) {
  const t = useTranslations('stepper');

  return (
    <ol className="flex flex-col gap-3 sm:flex-row sm:gap-4">
      {steps.map(({ label, state }, index) => (
        <li
          // Steps never reorder, and two steps may share a label, so the position is the key.
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed, ordered list of steps.
          key={index}
          data-state={state}
          aria-current={state === 'current' ? 'step' : undefined}
          className="flex min-w-0 items-center gap-2 sm:flex-1"
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums',
              state === 'complete' && 'border-transparent bg-success text-success-foreground',
              state === 'current' && 'border-foreground bg-foreground text-background',
              state === 'upcoming' && 'border-input text-muted-foreground',
            )}
          >
            {state === 'complete' ? <Check className="size-3.5" /> : index + 1}
          </span>
          <span
            className={cn(
              'text-sm',
              state === 'upcoming' ? 'text-muted-foreground' : 'font-medium text-foreground',
            )}
          >
            {label}
            {state === 'complete' ? <span className="sr-only"> {t('completed')}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
