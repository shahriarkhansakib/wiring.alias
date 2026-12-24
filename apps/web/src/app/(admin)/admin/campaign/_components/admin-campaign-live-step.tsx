'use client';

import type {
  ApiCampaignInsightResponse,
  ApiCampaignMetricsResponse,
  ApiPublishedCampaignResponse,
  CampaignDto,
  Organisation,
} from '@alias/contracts';
import { BarChart3, CheckCircle2, Circle, Pause, Play, Square } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fetchLatestBrief } from '@/lib/briefs-api';
import { fetchCreativeSets, latestCreativeSet } from '@/lib/creatives-api';
import { fetchLatestPlan } from '@/lib/plans-api';
import {
  endCampaign,
  getMetaConnectionApi,
  getPublishedCampaignApi,
  listCampaignInsightsApi,
  listCampaignMetricsApi,
  PublishingApiError,
  pauseCampaign,
  publishCampaignApi,
  recordCampaignResultsApi,
  resumeCampaign,
} from '@/lib/publishing-api';

export function AdminCampaignLiveStep({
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

  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [published, setPublished] = useState<ApiPublishedCampaignResponse | null>(null);
  const [metrics, setMetrics] = useState<ApiCampaignMetricsResponse[]>([]);
  const [insights, setInsights] = useState<ApiCampaignInsightResponse[]>([]);

  const [briefApproved, setBriefApproved] = useState(false);
  const [budgetApproved, setBudgetApproved] = useState(false);
  const [approvedBudgetPoisha, setApprovedBudgetPoisha] = useState<number | null>(null);
  const [creativesApproved, setCreativesApproved] = useState(false);
  const [creativeSetId, setCreativeSetId] = useState<string | null>(null);
  const [metaConnected, setMetaConnected] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [endDialogOpen, setEndDialogOpen] = useState(false);

  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');
  const [spendBdt, setSpendBdt] = useState('');
  const [impressions, setImpressions] = useState('');
  const [clicks, setClicks] = useState('');
  const [messages, setMessages] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setStatus('loading');
    try {
      const [brief, plan, sets, meta, pub] = await Promise.all([
        fetchLatestBrief(organisation.id, campaign.id),
        fetchLatestPlan(organisation.id, campaign.id),
        fetchCreativeSets(organisation.id, campaign.id),
        getMetaConnectionApi(organisation.id),
        getPublishedCampaignApi(organisation.id, campaign.id),
      ]);
      const latestSet = latestCreativeSet(sets.items);
      setBriefApproved(brief?.status === 'approved');
      const isBudgetApproved = plan?.status === 'approved';
      setBudgetApproved(isBudgetApproved);
      setApprovedBudgetPoisha(isBudgetApproved && plan ? plan.totalPoisha : null);
      setCreativesApproved(latestSet?.status === 'approved');
      setCreativeSetId(latestSet?.id ?? null);
      setMetaConnected(meta.status === 'connected');
      setPublished(pub);

      if (pub) {
        const [metricsRows, insightRows] = await Promise.all([
          listCampaignMetricsApi(organisation.id, campaign.id),
          listCampaignInsightsApi(organisation.id, campaign.id),
        ]);
        setMetrics(
          [...metricsRows].sort((a, b) => Date.parse(b.periodTo) - Date.parse(a.periodTo)),
        );
        setInsights(insightRows);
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

  const missingItems: string[] = [];
  if (!briefApproved) missingItems.push(t('checklist.brief'));
  if (!budgetApproved) missingItems.push(t('checklist.budget'));
  if (!creativesApproved) missingItems.push(t('checklist.creatives'));
  if (!metaConnected) missingItems.push(t('checklist.meta'));
  const canPublish = missingItems.length === 0 && Boolean(creativeSetId);

  async function handlePublish() {
    if (!canPublish || !creativeSetId) return;
    setBusyAction('publish');
    try {
      await publishCampaignApi(organisation.id, campaign.id, {
        creativeSetId,
        name: campaign.name,
      });
      toast.success(t('checklist.publishSuccess'));
      await loadData();
      await onChanged();
    } catch (error) {
      toast.error(
        error instanceof PublishingApiError ? error.message : t('checklist.publishError'),
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleStatusAction(action: 'pause' | 'resume' | 'end') {
    setBusyAction(action);
    try {
      if (action === 'pause') {
        await pauseCampaign(organisation.id, campaign.id);
        toast.success(t('controls.pauseSuccess'));
      } else if (action === 'resume') {
        await resumeCampaign(organisation.id, campaign.id);
        toast.success(t('controls.resumeSuccess'));
      } else {
        await endCampaign(organisation.id, campaign.id);
        setEndDialogOpen(false);
        toast.success(t('controls.endSuccess'));
      }
      await loadData();
      await onChanged();
    } catch (error) {
      toast.error(error instanceof PublishingApiError ? error.message : t('controls.actionError'));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveResults(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const fromMs = Date.parse(periodFrom);
    const toMs = Date.parse(periodTo);
    const spendTrimmed = spendBdt.trim();
    const impTrimmed = impressions.trim();
    const clicksTrimmed = clicks.trim();
    const msgsTrimmed = messages.trim();
    const spendNum = Number(spendTrimmed);
    const impNum = Number(impTrimmed);
    const clicksNum = Number(clicksTrimmed);
    const msgsNum = Number(msgsTrimmed);

    if (!periodFrom || !periodTo || Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs < fromMs) {
      setFormError(t('results.invalidPeriod'));
      return;
    }
    if (
      spendTrimmed === '' ||
      impTrimmed === '' ||
      clicksTrimmed === '' ||
      msgsTrimmed === '' ||
      !Number.isFinite(spendNum) ||
      spendNum < 0 ||
      !Number.isInteger(impNum) ||
      impNum < 0 ||
      !Number.isInteger(clicksNum) ||
      clicksNum < 0 ||
      !Number.isInteger(msgsNum) ||
      msgsNum < 0
    ) {
      setFormError(t('results.invalidNumbers'));
      return;
    }
    if (clicksNum > impNum) {
      setFormError(t('results.clicksGtImpressions'));
      return;
    }

    setBusyAction('results');
    try {
      await recordCampaignResultsApi(organisation.id, campaign.id, {
        periodFrom: new Date(fromMs).toISOString(),
        periodTo: new Date(toMs).toISOString(),
        spendPoisha: Math.round(spendNum * 100),
        impressions: impNum,
        clicks: clicksNum,
        messages: msgsNum,
      });
      setPeriodFrom('');
      setPeriodTo('');
      setSpendBdt('');
      setImpressions('');
      setClicks('');
      setMessages('');
      toast.success(t('results.saveSuccess'));
      await loadData();
      await onChanged();
    } catch (error) {
      if (error instanceof PublishingApiError && error.status === 409) {
        setFormError(t('results.duplicateError'));
      } else {
        setFormError(error instanceof PublishingApiError ? error.message : t('results.saveError'));
      }
    } finally {
      setBusyAction(null);
    }
  }

  if (status === 'loading') return <LoadingState />;
  if (status === 'error') return <ErrorState message={t('loadError')} onRetry={loadData} />;

  const formatBdt = (poisha: number) =>
    format.number(poisha / 100, { style: 'currency', currency: 'BDT' });

  if (!published) {
    const checks = [
      { label: t('checklist.brief'), ok: briefApproved },
      { label: t('checklist.budget'), ok: budgetApproved },
      { label: t('checklist.creatives'), ok: creativesApproved },
      { label: t('checklist.meta'), ok: metaConnected },
    ];
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('checklist.title')}</CardTitle>
          <CardDescription>{t('checklist.description')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {checks.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2">
                  {item.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span>{item.label}</span>
                </span>
                <Badge variant={item.ok ? 'success' : 'neutral'}>
                  {item.ok ? t('checklist.done') : t('checklist.missing')}
                </Badge>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between border-t pt-3 text-sm">
            <span className="text-muted-foreground">{t('checklist.approvedBudget')}</span>
            <span className="font-medium">
              {approvedBudgetPoisha !== null ? formatBdt(approvedBudgetPoisha) : '—'}
            </span>
          </div>

          {!canPublish && (
            <p className="text-sm text-muted-foreground">
              {t('checklist.blockedPrefix', { items: missingItems.join(', ') })}
            </p>
          )}

          <div>
            <Button
              type="button"
              disabled={!canPublish || busyAction !== null}
              onClick={handlePublish}
            >
              {busyAction === 'publish' ? t('checklist.publishing') : t('checklist.publishButton')}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>{published.name}</CardTitle>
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
            <div className="flex flex-wrap gap-2">
              {published.status === 'live' && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busyAction !== null}
                  onClick={() => handleStatusAction('pause')}
                >
                  <Pause className="mr-1.5 h-4 w-4" />
                  {t('controls.pause')}
                </Button>
              )}
              {published.status === 'paused' && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busyAction !== null}
                  onClick={() => handleStatusAction('resume')}
                >
                  <Play className="mr-1.5 h-4 w-4" />
                  {t('controls.resume')}
                </Button>
              )}
              {published.status !== 'ended' && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busyAction !== null}
                  onClick={() => setEndDialogOpen(true)}
                >
                  <Square className="mr-1.5 h-4 w-4" />
                  {t('controls.end')}
                </Button>
              )}
            </div>
          </div>
          <CardDescription>
            {t('checklist.approvedBudget')}: {formatBdt(published.budgetPoisha)}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('results.formTitle')}</CardTitle>
          <CardDescription>{t('results.formDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveResults} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="live-period-from">{t('results.periodFrom')}</Label>
                <Input
                  id="live-period-from"
                  type="date"
                  value={periodFrom}
                  onChange={(e) => setPeriodFrom(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="live-period-to">{t('results.periodTo')}</Label>
                <Input
                  id="live-period-to"
                  type="date"
                  value={periodTo}
                  onChange={(e) => setPeriodTo(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="live-spend-bdt">{t('results.spendBdt')}</Label>
                <Input
                  id="live-spend-bdt"
                  type="number"
                  min="0"
                  step="0.01"
                  value={spendBdt}
                  onChange={(e) => setSpendBdt(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="live-impressions">{t('results.impressions')}</Label>
                <Input
                  id="live-impressions"
                  type="number"
                  min="0"
                  step="1"
                  value={impressions}
                  onChange={(e) => setImpressions(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="live-clicks">{t('results.clicks')}</Label>
                <Input
                  id="live-clicks"
                  type="number"
                  min="0"
                  step="1"
                  value={clicks}
                  onChange={(e) => setClicks(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="live-messages">{t('results.messages')}</Label>
                <Input
                  id="live-messages"
                  type="number"
                  min="0"
                  step="1"
                  value={messages}
                  onChange={(e) => setMessages(e.target.value)}
                />
              </div>
            </div>
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <div>
              <Button type="submit" disabled={busyAction !== null}>
                {busyAction === 'results' ? t('results.submitting') : t('results.submit')}
              </Button>
            </div>
          </form>
        </CardContent>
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
              <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-6">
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
                  <span className="font-medium">{format.number(row.impressions)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">{t('results.clicks')}</span>
                  <span className="font-medium">{format.number(row.clicks)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">
                    {t('results.messages')}
                  </span>
                  <span className="font-medium">{format.number(row.messages)}</span>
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
        <CardContent className="flex flex-col gap-4">
          {insights.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('insights.empty')}</p>
          ) : (
            insights.map((item) => (
              <div key={item.id} className="flex flex-col gap-2 border-b pb-3 last:border-b-0">
                <p className="text-sm">{item.summary}</p>
                {'findings' in item && item.findings.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium">{t('insights.findingsLabel')}: </span>
                    {item.findings.join(' · ')}
                  </div>
                )}
                {'recommendations' in item && item.recommendations.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium">{t('insights.recommendationsLabel')}: </span>
                    {item.recommendations.join(' · ')}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <EmptyState
        icon={BarChart3}
        title={t('postAnalytics.emptyTitle')}
        description={t('postAnalytics.emptyDescription')}
      />

      <Dialog open={endDialogOpen} onOpenChange={setEndDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('controls.confirmEndTitle')}</DialogTitle>
            <DialogDescription>{t('controls.confirmEndDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEndDialogOpen(false)}>
              {t('controls.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busyAction !== null}
              onClick={() => handleStatusAction('end')}
            >
              {t('controls.confirmEndAction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
