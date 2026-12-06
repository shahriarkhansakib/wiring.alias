'use client';

import { ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { getBriefById } from '@/lib/data/briefs';
import { getCampaign } from '@/lib/data/campaigns';
import { isDemoError } from '@/lib/data/errors';
import { getOrganisation } from '@/lib/data/organisations';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { PageNotFound } from './page-not-found';

type RecordKind = 'organisation' | 'brief' | 'campaign';

/** The records an `[id]` route opens, and the data-layer read that finds each one. */
const READS: Record<RecordKind, (id: string) => Promise<unknown>> = {
  organisation: getOrganisation,
  brief: getBriefById,
  campaign: getCampaign,
};

type RecordAccessProps = {
  kind: RecordKind;
  /** Who is looking: staff are told to ask for the client, a client that it isn't theirs. */
  area: 'client' | 'admin';
  id: string;
  children: ReactNode;
};

/**
 * The access check of an `[id]` route, in one place before skeletons C and D build those screens.
 * The data layer decides (D2): a record of a client the persona may not see throws `forbidden`,
 * shown as "You don't have access to this client"; an unknown id reads as `null`, shown as
 * "Page not found".
 */
export function RecordAccess({ kind, area, id, children }: RecordAccessProps) {
  const t = useTranslations('access');
  const record = useDemoQuery(() => READS[kind](id), [kind, id]);

  if (record.status === 'loading') return <LoadingState label={t('loadingRecord')} />;
  if (record.status === 'error') {
    if (isDemoError(record.error) && record.error.code === 'forbidden') {
      return (
        <EmptyState
          icon={ShieldAlert}
          title={t(area === 'admin' ? 'noAccessTitle' : 'noAccessClientTitle')}
          description={t(area === 'admin' ? 'noAccessDescription' : 'noAccessClientDescription')}
        />
      );
    }
    return <ErrorState message={t('recordLoadError')} onRetry={record.retry} />;
  }
  if (record.data === null) return <PageNotFound />;
  return children;
}
