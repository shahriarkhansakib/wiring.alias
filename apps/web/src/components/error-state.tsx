'use client';

import { CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

type ErrorStateProps = {
  /** What went wrong, already translated by the screen. */
  message: string;
  /** Called once per click on "Try again". */
  onRetry: () => void;
  /** While the retry runs, the button shows a spinner, keeps focus and ignores clicks. */
  retrying?: boolean;
};

/**
 * What a screen shows when loading or an action failed: the message in an alert region
 * (`role="alert"`, announced at once) and a "Try again" button.
 *
 * `onRetry` is a function, so a screen that uses ErrorState must be a client component (or pass a
 * server action). Server components can't pass functions to client components.
 */
export function ErrorState({ message, onRetry, retrying = false }: ErrorStateProps) {
  const t = useTranslations('errorState');

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border px-6 py-10 text-center">
      <div role="alert" className="flex max-w-sm flex-col items-center gap-2">
        <CircleAlert aria-hidden="true" className="size-6 text-destructive" />
        <p className="text-sm">{message}</p>
      </div>
      <Button variant="outline" loading={retrying} onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
}
