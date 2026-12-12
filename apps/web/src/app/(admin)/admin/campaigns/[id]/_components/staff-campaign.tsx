'use client';

import { ArrowLeft, ChartNoAxesColumn } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { DetailField } from '@/app/_components/detail-field';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { MetricTile } from '@/components/metric-tile';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { clickThroughRate, costPerClick } from '@/lib/campaign-rates';
import { getCampaign, getCampaignMetrics, getInsight } from '@/lib/data/campaigns';
import { getOrganisation } from '@/lib/data/organisations';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** CTR with two decimals (2.04%). */
const PERCENT = { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/** The campaign, its client, its metrics and the full insight (staff only, D14). */
async function readCampaign(campaignId: string) {
  const campaign = await getCampaign(campaignId);
  // `RecordAccess` already showed "not found"; this is only the moment after a reset removed it.
  if (!campaign) return null;
  const [organisation, metrics, insight] = await Promise.all([
    getOrganisation(campaign.organisationId),
    getCampaignMetrics(campaignId),
    getInsight(campaignId),
  ]);
  return { campaign, organisation, metrics, insight };
}

/** A titled bullet list of the insight (findings, recommendations). */
function InsightList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm text-muted-foreground">{title}</h3>
      <ul className="list-disc pl-5 text-sm">
        {items.map((item, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static list, never reordered.
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * One campaign for staff (`/admin/campaigns/[id]`): status, client, dates, budget, the six
 * `MetricTile`s (CTR and CPC derived), the insights agent's analysis and its **next-run
 * recommendations** (staff only, D14). Primary: **Open client** (D5). "Use for next run" is Later.
 */
export function StaffCampaign({ campaignId }: { campaignId: string }) {
  const t = useTranslations('adminCampaign');
  const format = useFormatter();
  const screen = useDemoQuery(() => readCampaign(campaignId), [campaignId]);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { campaign, organisation, metrics, insight } = screen.data;
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const ctr = metrics ? clickThroughRate(metrics) : null;
  const cpc = metrics ? costPerClick(metrics) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/admin/campaign?client=${campaign.organisationId}&step=live`}
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{t('backToCampaign')}</span>
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}</h1>
        <CampaignStatusBadge status={campaign.status} />
      </div>

      <Card>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DetailField label={t('client')}>
              {organisation?.name ?? campaign.organisationId}
            </DetailField>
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
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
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
        <div className="grid gap-6 lg:grid-cols-2">
          <Card role="region" aria-labelledby="analysis-title">
            <CardHeader>
              <CardTitle>
                <h2 id="analysis-title">{t('analysis')}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-sm text-muted-foreground">{t('summary')}</h3>
                <p>{insight.summary}</p>
              </div>
              <InsightList title={t('findings')} items={insight.findings} />
            </CardContent>
          </Card>
          <Card role="region" aria-labelledby="recommendations-title">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-3">
                <h2 id="recommendations-title">{t('recommendations')}</h2>
                <Badge variant="neutral">{t('staffOnly')}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-4">
              <ul className="list-disc pl-5 text-sm">
                {insight.recommendations.map((item, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a static list, never reordered.
                  <li key={index}>{item}</li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" disabled>
                  {t('useForNextRun')}
                </Button>
                <span className="text-xs text-muted-foreground">{t('comingLater')}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
