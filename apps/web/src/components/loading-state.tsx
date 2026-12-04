import { useTranslations } from 'next-intl';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Skeleton lines while content loads, plus "Loading…" for screen readers in a polite live region
 * (`role="status"`). Pass `label` (already translated) to say what is loading.
 */
export function LoadingState({ lines = 3, label }: { lines?: number; label?: string }) {
  const t = useTranslations('loadingState');

  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{label ?? t('label')}</span>
      {Array.from({ length: lines }, (_, index) => (
        // The lines never reorder, so the index is a stable key.
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder lines.
        <Skeleton key={index} className="h-4 last:w-2/3" />
      ))}
    </div>
  );
}
