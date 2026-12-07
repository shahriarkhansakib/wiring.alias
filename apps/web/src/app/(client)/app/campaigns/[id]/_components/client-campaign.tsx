'use client';

import { ChartNoAxesColumn } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { CampaignStatusBadge } from '@/app/(client)/app/_components/campaign-status-badge';
import { DetailField } from '@/app/(client)/app/_components/detail-field';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { MetricTile } from '@/components/metric-tile';
import { Money } from '@/components/money';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { clickThroughRate, costPerClick } from '@/lib/campaign-rates';
import { getCampaign, getCampaignMetrics, getInsightSummary } from '@/lib/data/campaigns';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** CTR with two decimals (2.04%). */
const PERCENT = { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/** The campaign, its metrics and the client-visible insight summary (D14). */
async function readCampaign(campaignId: string) {
  const campaign = await getCampaign(campaignId);
  // `RecordAccess` already showed "not found"; this is only the moment after a reset removed it.
  if (!campaign) return null;
  const [metrics, insight] = await Promise.all([
    getCampaignMetrics(campaignId),
    getInsightSummary(campaignId),
  ]);
  return { campaign, metrics, insight };
}

/**
 * One campaign (`/app/campaigns/[id]`): status, dates, budget, the six `MetricTile`s (CTR and CPC
 * derived, never stored) and the insight **summary** only; the next-run recommendations stay in
 * the admin panel (D14). Primary: **Chat with Alias about these results** (D5).
 */
export function ClientCampaign({ campaignId }: { campaignId: string }) {
  const t = useTranslations('clientCampaign');
  const format = useFormatter();
  const screen = useDemoQuery(() => readCampaign(campaignId), [campaignId]);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { campaign, metrics, insight } = screen.data;
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const ctr = metrics ? clickThroughRate(metrics) : null;
  const cpc = metrics ? costPerClick(metrics) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}</h1>
        <CampaignStatusBadge status={campaign.status} />
      </div>

      <Card>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3">
            <DetailField label={t('published')}>{date(campaign.publishedAt)}</DetailField>
            <DetailField label={t('period')}>
              {metrics
                ? t('periodValue', { from: date(metrics.from), to: date(metrics.to) })
                : t('running')}
            </DetailField>
            <DetailField label={t('budget')}>
              <Money amount={campaign.budget} />
            </DetailField>
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby="results-title" className="flex flex-col gap-3">
        <h2 id="results-title" className="text-lg font-semibold">
          {t('results')}
        </h2>
        {metrics ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <MetricTile label={t('spend')} value={<Money amount={metrics.spend} />} />
            <MetricTile label={t('impressions')} value={format.number(metrics.impressions)} />
            <MetricTile label={t('clicks')} value={format.number(metrics.clicks)} />
            <MetricTile
              label={t('ctr')}
              value={ctr === null ? t('notYet') : format.number(ctr, PERCENT)}
            />
            <MetricTile
              label={t('cpc')}
              value={cpc === null ? t('notYet') : <Money amount={cpc} />}
            />
            <MetricTile label={t('messages')} value={format.number(metrics.messages)} />
          </div>
        ) : (
          <EmptyState
            icon={ChartNoAxesColumn}
            title={t('noResultsTitle')}
            description={t('noResults')}
          />
        )}
      </section>

      {insight ? (
        <Card role="region" aria-labelledby="insight-title">
          <CardHeader>
            <CardTitle>
              <h2 id="insight-title">{t('insight')}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p>{insight.summary}</p>
          </CardContent>
        </Card>
      ) : null}

      <div>
        <Link href="/app/chat" className={buttonVariants()}>
          {t('chat')}
        </Link>
      </div>
    </div>
  );
}
