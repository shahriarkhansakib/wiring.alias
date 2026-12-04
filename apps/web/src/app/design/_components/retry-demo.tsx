'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ErrorState } from '@/components/error-state';

/** ErrorState with a visible retry count, so a test (or a reviewer) can see each call. */
export function RetryDemo() {
  const t = useTranslations('design.states');
  const [retries, setRetries] = useState(0);

  return (
    <div className="flex flex-col gap-2">
      <ErrorState message={t('errorMessage')} onRetry={() => setRetries((count) => count + 1)} />
      <p className="text-xs text-muted-foreground" data-testid="retry-count">
        {t('retries', { count: retries })}
      </p>
    </div>
  );
}
