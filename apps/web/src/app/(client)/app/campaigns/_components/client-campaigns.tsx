'use client';

import { ArrowRight, Megaphone } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { listCampaignsWithMetrics } from '@/lib/data/campaigns';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

async function readCampaigns() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return listCampaignsWithMetrics(selectedOrganisationId);
}

/**
 * The workspace's campaigns (`/app/campaigns`), newest first; each card is fully clickable and
 * surfaces headline KPIs when results are in. An `EmptyState` before the first campaign.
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
      {campaigns.data.map(({ campaign, metrics }) => (
        <li key={campaign.id}>
          <Link
            href={`/app/campaigns/${campaign.id}`}
            className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Card className="transition-colors group-hover:border-primary/60">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <h2 className="group-hover:underline group-hover:underline-offset-4">
                      {campaign.name}
                    </h2>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                    />
                  </CardTitle>
                  <CampaignStatusBadge status={campaign.status} />
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <p>
                  {t('published', {
                    date: format.dateTime(new Date(campaign.publishedAt), { dateStyle: 'medium' }),
                  })}
                </p>
                <p>
                  {t('budget')} <Money amount={campaign.budget} className="text-foreground" />
                </p>
                {metrics ? (
                  <>
                    <p>
                      {t('spend')} <Money amount={metrics.spend} className="text-foreground" />
                    </p>
                    <p>
                      {t('messages')}{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {format.number(metrics.messages)}
                      </span>
                    </p>
                  </>
                ) : null}
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
