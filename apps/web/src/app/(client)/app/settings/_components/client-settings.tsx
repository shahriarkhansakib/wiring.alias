'use client';

import { CircleCheck, Unplug } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { DetailField } from '@/app/(client)/app/_components/detail-field';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getMetaConnection, listMetaAdAccounts } from '@/lib/data/meta';
import { getOrganisation } from '@/lib/data/organisations';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { ConnectMetaDialog } from './connect-meta-dialog';

/** The signed-in client, the selected workspace, its Meta connection and the accounts to pick. */
async function readSettings() {
  const { persona, selectedOrganisationId } = await getSession();
  if (!persona || !selectedOrganisationId) return null;
  const [organisation, meta, accounts] = await Promise.all([
    getOrganisation(selectedOrganisationId),
    getMetaConnection(selectedOrganisationId),
    listMetaAdAccounts(selectedOrganisationId),
  ]);
  if (!organisation) return null;
  return { persona, organisation, meta, accounts };
}

/**
 * Settings (`/app/settings`): the workspace's Meta connection, with **Connect Meta** (the
 * simulated consent, D9) while it is not connected, and the profile, read-only. Disconnecting,
 * members and editing the profile are Later.
 */
export function ClientSettings() {
  const t = useTranslations('clientSettings');
  const format = useFormatter();
  const screen = useDemoQuery(readSettings, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { persona, organisation, meta, accounts } = screen.data;

  return (
    <div className="flex flex-col gap-6">
      <Card role="region" aria-labelledby="meta-title">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>
              <h2 id="meta-title">{t('metaTitle')}</h2>
            </CardTitle>
            {meta.status === 'connected' ? (
              <Badge variant="success">
                <CircleCheck aria-hidden="true" />
                {t('connected')}
              </Badge>
            ) : (
              <Badge variant="neutral">
                <Unplug aria-hidden="true" />
                {t('notConnected')}
              </Badge>
            )}
          </div>
          <CardDescription>
            {meta.status === 'connected'
              ? t('connectedDescription')
              : t('notConnectedDescription', { organisation: organisation.name })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {meta.status === 'connected' ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailField label={t('adAccount')}>{meta.adAccountName}</DetailField>
              <DetailField label={t('adAccountId')}>{meta.adAccountId}</DetailField>
              <DetailField label={t('page')}>{meta.pageName}</DetailField>
              <DetailField label={t('connectedAt')}>
                {format.dateTime(new Date(meta.connectedAt), { dateStyle: 'medium' })}
              </DetailField>
            </dl>
          ) : (
            <ConnectMetaDialog
              key={organisation.id}
              organisationId={organisation.id}
              accounts={accounts}
            />
          )}
        </CardContent>
      </Card>

      <Card role="region" aria-labelledby="profile-title">
        <CardHeader>
          <CardTitle>
            <h2 id="profile-title">{t('profileTitle')}</h2>
          </CardTitle>
          <CardDescription>{t('profileDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          <Avatar size="lg" aria-hidden="true">
            <AvatarFallback>{initialsOf(persona.name)}</AvatarFallback>
          </Avatar>
          <dl className="grid flex-1 gap-4 sm:grid-cols-2">
            <DetailField label={t('name')}>{persona.name}</DetailField>
            <DetailField label={t('email')} className="break-all">
              {persona.email}
            </DetailField>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
