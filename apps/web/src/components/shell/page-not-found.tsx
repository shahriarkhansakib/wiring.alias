import { Compass } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/empty-state';
import { HomeLink } from './home-link';

/**
 * "Page not found": the heading, an `EmptyState` and **Go home** (the one primary action). Used by
 * `app/not-found.tsx` and, inside a shell, by `RecordAccess` for an unknown id (it checks in the
 * browser, where Next's `notFound()` is not documented to work).
 */
export function PageNotFound() {
  const t = useTranslations('notFound');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <EmptyState
        icon={Compass}
        title={t('emptyTitle')}
        description={t('description')}
        action={<HomeLink />}
      />
    </div>
  );
}
