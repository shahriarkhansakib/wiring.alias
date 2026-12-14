'use client';

import { ArrowLeft, ChartNoAxesColumn, Pause, Play, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { DetailField } from '@/app/_components/detail-field';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { MetricTile } from '@/components/metric-tile';
import { Money } from '@/components/money';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { clickThroughRate, costPerClick } from '@/lib/campaign-rates';
import {
  getCampaign,
  getCampaignMetrics,
  getInsightSummary,
  toggleCampaignPause,
} from '@/lib/data/campaigns';
import { getCurrentRun, startNextRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** CTR with two decimals (2.04%). */
const PERCENT = { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/** Deterministic 14-day distribution weights for the client results trend bar chart. */
const DAILY_WEIGHTS = [5, 6, 7, 6, 8, 9, 10, 7, 8, 9, 8, 6, 6, 5] as const;
const WEIGHT_SUM = DAILY_WEIGHTS.reduce((sum, weight) => sum + weight, 0);

/** The campaign, its metrics, client-visible insight summary (D14), and whether a next run can start. */
async function readCampaign(campaignId: string) {
  const campaign = await getCampaign(campaignId);
  // `RecordAccess` already showed "not found"; this is only the moment after a reset removed it.
  if (!campaign) return null;
  const [metrics, insight, currentRun] = await Promise.all([
    getCampaignMetrics(campaignId),
    getInsightSummary(campaignId),
    getCurrentRun(campaign.organisationId),
  ]);
  const canStartNextRun =
    currentRun !== null && currentRun.id === campaign.runId && currentRun.stage === 'results';
  return { campaign, metrics, insight, canStartNextRun };
}

/**
 * One campaign (`/app/campaigns/[id]`): back link, status, dates, budget & spend bar, the six
 * `MetricTile`s (with CTR/CPC plain-language hints), 14-day trend, and insight **summary** only
 * (D14). Primary: **Chat with Alias about these results** (D5).
 */
export function ClientCampaign({
  campaignId,
  embedded = false,
}: {
  campaignId: string;
  embedded?: boolean;
}) {
  const t = useTranslations('clientCampaign');
  const format = useFormatter();
  const router = useRouter();
  const screen = useDemoQuery(() => readCampaign(campaignId), [campaignId]);
  const [togglingPause, setTogglingPause] = useState(false);
  const [startingNext, setStartingNext] = useState(false);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { campaign, metrics, insight, canStartNextRun } = screen.data;
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const ctr = metrics ? clickThroughRate(metrics) : null;
  const cpc = metrics ? costPerClick(metrics) : null;
  const spendPercent =
    metrics && campaign.budget > 0
      ? Math.min(100, Math.round((metrics.spend / campaign.budget) * 100))
      : null;

  async function handleTogglePause() {
    if (togglingPause) return;
    setTogglingPause(true);
    try {
      await toggleCampaignPause({ campaignId: campaign.id });
      toast.success(campaign.status === 'live' ? t('pausedToast') : t('resumedToast'));
    } catch {
      toast.error(t('pauseError'));
    } finally {
      setTogglingPause(false);
    }
  }

  async function handleStartNextRun() {
    if (startingNext) return;
    setStartingNext(true);
    try {
      await startNextRun({ organisationId: campaign.organisationId });
      toast.success(t('nextRunStarted'));
      router.push('/app/chat');
    } catch {
      toast.error(t('nextRunError'));
    } finally {
      setStartingNext(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CampaignStatusBadge status={campaign.status} />
          {!metrics && campaign.status !== 'ended' ? (
            <Button
              type="button"
              variant="outline"
              loading={togglingPause}
              onClick={() => void handleTogglePause()}
            >
              {campaign.status === 'live' ? (
                <>
                  <Pause aria-hidden="true" className="size-4" />
                  {t('pauseCampaign')}
                </>
              ) : (
                <>
                  <Play aria-hidden="true" className="size-4" />
                  {t('resumeCampaign')}
                </>
              )}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Link
            href="/app/campaigns"
            className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t('backToCampaigns')}
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}</h1>
              <CampaignStatusBadge status={campaign.status} />
            </div>
            {!metrics && campaign.status !== 'ended' ? (
              <Button
                type="button"
                variant="outline"
                loading={togglingPause}
                onClick={() => void handleTogglePause()}
              >
                {campaign.status === 'live' ? (
                  <>
                    <Pause aria-hidden="true" className="size-4" />
                    {t('pauseCampaign')}
                  </>
                ) : (
                  <>
                    <Play aria-hidden="true" className="size-4" />
                    {t('resumeCampaign')}
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>
      )}

      <Card>
        <CardContent className="flex flex-col gap-4">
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
          {metrics && spendPercent !== null ? (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{t('spendProgress')}</span>
                <span className="tabular-nums">
                  <Money amount={metrics.spend} className="font-medium text-foreground" /> /{' '}
                  <Money amount={campaign.budget} /> ({spendPercent}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${spendPercent}%` }}
                />
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <section aria-labelledby="results-title" className="flex flex-col gap-3">
        <h2 id="results-title" className="text-lg font-semibold">
          {t('results')}
        </h2>
        {metrics ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetricTile label={t('spend')} value={<Money amount={metrics.spend} />} />
              <MetricTile label={t('impressions')} value={format.number(metrics.impressions)} />
              <MetricTile label={t('clicks')} value={format.number(metrics.clicks)} />
              <MetricTile
                label={t('ctr')}
                hint={t('ctrHint')}
                value={ctr === null ? t('notYet') : format.number(ctr, PERCENT)}
              />
              <MetricTile
                label={t('cpc')}
                hint={t('cpcHint')}
                value={cpc === null ? t('notYet') : <Money amount={cpc} />}
              />
              <MetricTile label={t('messages')} value={format.number(metrics.messages)} />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h3 className="text-base">{t('dailyTrend')}</h3>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className="flex h-28 items-end gap-1.5"
                  role="img"
                  aria-label={t('dailyTrendLabel', { messages: metrics.messages })}
                >
                  {DAILY_WEIGHTS.map((weight, index) => {
                    const dayMessages = Math.max(
                      1,
                      Math.round((metrics.messages * weight) / WEIGHT_SUM),
                    );
                    const heightPct = Math.round((weight / 10) * 100);
                    return (
                      <div
                        // biome-ignore lint/suspicious/noArrayIndexKey: fixed 14-day series
                        key={index}
                        className="flex flex-1 flex-col items-center gap-1"
                        title={t('dayTooltip', { day: index + 1, messages: dayMessages })}
                      >
                        <div className="flex h-20 w-full items-end">
                          <div
                            className="w-full rounded-t bg-primary/80 transition-all hover:bg-primary"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {index + 1}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </>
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

      <div className="flex flex-wrap items-center gap-3">
        <Link href="/app/chat" className={buttonVariants()}>
          {t('chat')}
        </Link>
        {canStartNextRun ? (
          <Button
            type="button"
            variant="outline"
            loading={startingNext}
            onClick={() => void handleStartNextRun()}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('startNextRun')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
