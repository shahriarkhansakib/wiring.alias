'use client';

import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { listDemoPersonas, signIn } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** The "View as" personas from the data layer, each with a button that signs in as them. */
export function DemoPersonaList() {
  const t = useTranslations('designDemoData');
  const personas = useDemoQuery(listDemoPersonas, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('personasTitle')}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {personas.status === 'loading' && <LoadingState label={t('loadingPersonas')} />}
        {personas.status === 'error' && (
          <ErrorState message={t('loadError')} onRetry={personas.retry} />
        )}
        {personas.status === 'success' && (
          <ul className="flex flex-col gap-3">
            {personas.data.map((persona) => (
              <li key={persona.id} className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {persona.name}{' '}
                  <span className="text-sm text-muted-foreground">
                    {t('role', { role: persona.role })}
                  </span>
                </span>
                <Button variant="outline" onClick={() => signIn({ email: persona.email })}>
                  {t('signInAs', { name: persona.name })}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
