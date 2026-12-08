'use client';

import { Megaphone } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { listCampaigns } from '@/lib/data/campaigns';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

async function readCampaigns() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return listCampaigns(selectedOrganisationId);
}

/**
 * The workspace's campaigns (`/app/campaigns`), newest first; each card's title opens it (the
 * view's primary action, D5). An `EmptyState` before the first campaign.
 */
export function ClientCampaigns() {
  const t = useTranslations('clientCampaigns');
  const format = useFormatter();
  const campaigns = useDemoQuery(readCampaigns, []);

  if (campaigns.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={campaigns.retry} />;
  }
  if (campaigns.status === 'loading' || campaigns.data === null) return <LoadingState />;

  if (campaigns.data.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t('emptyTitle')}
        description={t('empty')}
        action={
          <Link href="/app" className={buttonVariants()}>
            {t('emptyAction')}
          </Link>
        }
      />
    );
  }

  return (
    <ul className="flex flex-col gap-4">
      {campaigns.data.map((campaign) => (
        <li key={campaign.id}>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>
                  <h2>
                    <Link
                      href={`/app/campaigns/${campaign.id}`}
                      className="rounded-sm underline underline-offset-4"
                    >
                      {campaign.name}
                    </Link>
                  </h2>
                </CardTitle>
                <CampaignStatusBadge status={campaign.status} />
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
              <p>
                {t('published', {
                  date: format.dateTime(new Date(campaign.publishedAt), { dateStyle: 'medium' }),
                })}
              </p>
              <p>
                {t('budget')} <Money amount={campaign.budget} className="text-foreground" />
              </p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
