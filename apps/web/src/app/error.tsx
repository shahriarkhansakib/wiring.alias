'use client';

import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/error-state';

/**
 * The error page: Next renders it when a page under the root layout throws while rendering.
 * `retry` (Next 16) re-fetches and re-renders the failed segment; the older `reset` only clears
 * the error state and re-renders what it had, which would usually fail the same way again.
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('errorPage');

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <ErrorState message={t('message')} onRetry={retry} />
    </main>
  );
}
