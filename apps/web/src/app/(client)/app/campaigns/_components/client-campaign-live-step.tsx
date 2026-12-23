'use client';

import type {
  ApiCampaignMetricsResponse,
  ApiPublishedCampaignResponse,
  CampaignDto,
  Organisation,
} from '@alias/contracts';
import { BarChart3, Clock, Pause, Play } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getPublishedCampaignApi,
  listCampaignInsightsApi,
  listCampaignMetricsApi,
  PublishingApiError,
  pauseCampaign,
  resumeCampaign,
} from '@/lib/publishing-api';

type ClientInsightSummary = {
  id: string;
  summary: string;
  createdAt: string;
};

export function ClientCampaignLiveStep({
  organisation,
  campaign,
  onChanged,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
  onChanged: () => Promise<void> | void;
}) {
  const t = useTranslations('campaignLive');
  const format = useFormatter();
  const { access } = useSession();
  const isOwner = Boolean(
    access?.user.userId && access.user.userId === organisation.createdByUserId,
  );

  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [published, setPublished] = useState<ApiPublishedCampaignResponse | null>(null);
  const [metrics, setMetrics] = useState<ApiCampaignMetricsResponse[]>([]);
  const [insights, setInsights] = useState<ClientInsightSummary[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setStatus('loading');
    try {
      const pub = await getPublishedCampaignApi(organisation.id, campaign.id);
      setPublished(pub);
      if (pub) {
        const [metricsRows, insightRows] = await Promise.all([
          listCampaignMetricsApi(organisation.id, campaign.id),
          listCampaignInsightsApi(organisation.id, campaign.id),
        ]);
        setMetrics(
          [...metricsRows].sort((a, b) => Date.parse(b.periodTo) - Date.parse(a.periodTo)),
        );
        setInsights(
          insightRows.map((row) => ({
            id: row.id,
            summary: row.summary,
            createdAt: row.createdAt,
          })),
        );
      } else {
        setMetrics([]);
        setInsights([]);
      }
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [organisation.id, campaign.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleOwnerAction(action: 'pause' | 'resume') {
    setBusyAction(action);
    try {
      if (action === 'pause') {
        await pauseCampaign(organisation.id, campaign.id);
        toast.success(t('controls.pauseSuccess'));
      } else {
        await resumeCampaign(organisation.id, campaign.id);
        toast.success(t('controls.resumeSuccess'));
      }
      await loadData();
      await onChanged();
    } catch (error) {
      toast.error(error instanceof PublishingApiError ? error.message : t('controls.actionError'));
    } finally {
      setBusyAction(null);
    }
  }

  if (status === 'loading') return <LoadingState />;
  if (status === 'error') return <ErrorState message={t('loadError')} onRetry={loadData} />;

  if (!published) {
    return (
      <EmptyState
        icon={Clock}
        title={t('clientWaiting.title')}
        description={t('clientWaiting.description')}
      />
    );
  }

  const formatBdt = (poisha: number) =>
    format.number(poisha / 100, { style: 'currency', currency: 'BDT' });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="break-words">{published.name}</CardTitle>
              <Badge
                variant={
                  published.status === 'live'
                    ? 'success'
                    : published.status === 'paused'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {t(`status.${published.status}`)}
              </Badge>
            </div>
            {isOwner && published.status === 'live' && (
              <Button
                type="button"
                variant="outline"
                disabled={busyAction !== null}
                onClick={() => handleOwnerAction('pause')}
              >
                <Pause className="mr-1.5 h-4 w-4" />
                {t('controls.pause')}
              </Button>
            )}
            {isOwner && published.status === 'paused' && (
              <Button
                type="button"
                variant="outline"
                disabled={busyAction !== null}
                onClick={() => handleOwnerAction('resume')}
              >
                <Play className="mr-1.5 h-4 w-4" />
                {t('controls.resume')}
              </Button>
            )}
          </div>
          <CardDescription>
            {t('checklist.approvedBudget')}: {formatBdt(published.budgetPoisha)}
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="flex flex-col gap-3">
        <h3 className="text-base font-medium">{t('results.historyTitle')}</h3>
        {metrics.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title={t('results.emptyTitle')}
            description={t('results.emptyDescription')}
          />
        ) : (
          metrics.map((row) => (
            <Card key={row.id}>
              <CardHeader className="pb-2">
                <CardDescription>
                  {format.dateTime(new Date(row.periodFrom), { dateStyle: 'medium' })} –{' '}
                  {format.dateTime(new Date(row.periodTo), { dateStyle: 'medium' })}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground block text-xs">
                    {t('results.spendBdt')}
                  </span>
                  <span className="font-medium">{formatBdt(row.spendPoisha)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">
                    {t('results.impressions')}
                  </span>
                  <span className="font-medium">{row.impressions.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">{t('results.clicks')}</span>
                  <span className="font-medium">{row.clicks.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">
                    {t('results.messages')}
                  </span>
                  <span className="font-medium">{row.messages.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">{t('results.ctr')}</span>
                  <span className="font-medium">{row.impressions > 0 ? `${row.ctr}%` : '0%'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">{t('results.cpc')}</span>
                  <span className="font-medium">
                    {row.clicks > 0 ? formatBdt(row.cpcPoisha) : formatBdt(0)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('insights.title')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {insights.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('insights.empty')}</p>
          ) : (
            insights.map((item) => (
              <p key={item.id} className="text-sm break-words">
                {item.summary}
              </p>
            ))
          )}
        </CardContent>
      </Card>

      <EmptyState
        icon={BarChart3}
        title={t('postAnalytics.emptyTitle')}
        description={t('postAnalytics.emptyDescription')}
      />
    </div>
  );
}
