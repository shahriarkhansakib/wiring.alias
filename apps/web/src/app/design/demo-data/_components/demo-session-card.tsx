'use client';

import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** Who is signed in. Updates when the persona list signs someone in: one store, many readers. */
export function DemoSessionCard() {
  const t = useTranslations('designDemoData');
  const session = useDemoQuery(getSession, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('sessionTitle')}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {session.status === 'loading' && <LoadingState lines={1} label={t('loadingSession')} />}
        {session.status === 'error' && (
          <ErrorState message={t('loadError')} onRetry={session.retry} />
        )}
        {session.status === 'success' && (
          <p data-testid="signed-in-as">
            {session.data.persona
              ? t('signedInAs', { name: session.data.persona.name })
              : t('signedOut')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
