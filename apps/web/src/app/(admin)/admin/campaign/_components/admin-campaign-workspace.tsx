'use client';

import {
  type Brief,
  type BudgetPlan,
  type Campaign,
  type CampaignMetrics,
  type ClientOrganisation,
  type Conversation,
  type CreativeSet,
  formatBdt,
  type Insight,
  type MetaConnection,
  type Run,
} from '@alias/contracts';
import { FileText, Images, Megaphone, PiggyBank, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { DetailField } from '@/app/_components/detail-field';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { EditCreativeDialog } from '@/app/(admin)/admin/studio/_components/edit-creative-dialog';
import { RegenerateCreativeDialog } from '@/app/(admin)/admin/studio/_components/regenerate-creative-dialog';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { CreativePreview } from '@/components/creative-preview';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { MetricTile } from '@/components/metric-tile';
import { Money } from '@/components/money';
import { type Step, Stepper } from '@/components/stepper';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { clickThroughRate, costPerClick } from '@/lib/campaign-rates';
import { isStaffInternallyApproved } from '@/lib/data/approval';
import { approveBrief, getBrief, internalApproveBrief } from '@/lib/data/briefs';
import {
  getCampaignForRun,
  getCampaignMetrics,
  getInsight,
  publishCampaign,
} from '@/lib/data/campaigns';
import { getOrganisationConversation } from '@/lib/data/conversations';
import {
  approveCreatives,
  generateCreatives,
  getCreativeSet,
  internalApproveCreatives,
} from '@/lib/data/creatives';
import { getMetaConnection } from '@/lib/data/meta';
import { listClientsFor } from '@/lib/data/organisations';
import { approvePlan, generatePlan, getPlan, internalApprovePlan } from '@/lib/data/plans';
import { getCurrentRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';

const CAMPAIGN_STEPS = ['brief', 'budget', 'creatives', 'live'] as const;
type InPlaceStep = (typeof CAMPAIGN_STEPS)[number];

const PERCENT = { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

type WorkspaceBundle = {
  clients: ClientOrganisation[];
  selectedClient: ClientOrganisation;
  run: Run | null;
  conversation: Conversation | null;
  meta: MetaConnection;
  brief: Brief | null;
  plan: BudgetPlan | null;
  creativeSet: CreativeSet | null;
  campaign: Campaign | null;
  metrics: CampaignMetrics | null;
  insight: Insight | null;
};

function parseStep(value: string | null): InPlaceStep | null {
  if (value === 'brief' || value === 'budget' || value === 'creatives' || value === 'live') {
    return value;
  }
  return null;
}

function defaultStepForRun(run: Run | null): InPlaceStep {
  if (!run) return 'brief';
  switch (run.stage) {
    case 'intake':
    case 'brief':
      return 'brief';
    case 'plan':
      return 'budget';
    case 'creatives':
      return 'creatives';
    case 'publishing':
    case 'live':
    case 'results':
      return 'live';
  }
}

function activeStageIndex(run: Run | null): number {
  if (!run || run.stage === 'intake') return 0;
  if (run.stage === 'brief') return 1;
  if (run.stage === 'plan') return 2;
  if (run.stage === 'creatives') return 3;
  return 4;
}

async function readAdminCampaignWorkspace(
  requestedClientId: string | null,
): Promise<WorkspaceBundle | null> {
  const clients = await listClientsFor();
  const selectedClient =
    clients.find((client) => client.id === requestedClientId) ?? clients[0] ?? null;
  if (!selectedClient) return null;

  const [run, conversation, meta] = await Promise.all([
    getCurrentRun(selectedClient.id),
    getOrganisationConversation(selectedClient.id),
    getMetaConnection(selectedClient.id),
  ]);

  if (!run) {
    return {
      clients,
      selectedClient,
      run: null,
      conversation,
      meta,
      brief: null,
      plan: null,
      creativeSet: null,
      campaign: null,
      metrics: null,
      insight: null,
    };
  }

  const [brief, plan, creativeSet, campaign] = await Promise.all([
    getBrief(run.id),
    getPlan(run.id),
    getCreativeSet(run.id),
    getCampaignForRun(run.id),
  ]);

  const [metrics, insight] = campaign
    ? await Promise.all([getCampaignMetrics(campaign.id), getInsight(campaign.id)])
    : [null, null];

  return {
    clients,
    selectedClient,
    run,
    conversation,
    meta,
    brief,
    plan,
    creativeSet,
    campaign,
    metrics,
    insight,
  };
}

/**
 * Unified Admin Campaign workspace (`/admin/campaign`):
 * - Client switcher + run metadata
 * - 5-step horizontal stepper (`Chat` → `Brief` → `Budget` → `Creatives` → `Live`)
 *   - Clicking **Chat** navigates to `/admin/inbox`
 *   - Clicking **Brief**, **Budget**, **Creatives**, or **Live** switches the section in-place
 * - Separate **Approve** and **Send to client** buttons on reviewable outputs.
 */
export function AdminCampaignWorkspace({
  initialClientId,
  initialStep,
}: {
  initialClientId: string | null;
  initialStep: string | null;
}) {
  const t = useTranslations('adminCampaignWorkspace');
  const briefT = useTranslations('adminBrief');
  const plannerT = useTranslations('adminPlanner');
  const studioT = useTranslations('adminStudio');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const router = useRouter();

  const [clientId, setClientId] = useState<string | null>(initialClientId);
  const [chosenStep, setChosenStep] = useState<InPlaceStep | null>(parseStep(initialStep));
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [generatingCreatives, setGeneratingCreatives] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const query = useDemoQuery(() => readAdminCampaignWorkspace(clientId), [clientId]);

  if (query.status === 'loading') return <LoadingState />;
  if (query.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={query.retry} />;
  }
  if (!query.data) {
    return (
      <EmptyState icon={Megaphone} title={t('emptyTitle')} description={t('emptyDescription')} />
    );
  }

  const {
    clients,
    selectedClient,
    run,
    conversation,
    meta,
    brief,
    plan,
    creativeSet,
    campaign,
    metrics,
    insight,
  } = query.data;

  const activeStep = chosenStep ?? defaultStepForRun(run);
  const stageIdx = activeStageIndex(run);

  function syncUrl(nextClientId: string, nextStep: InPlaceStep) {
    router.replace(`/admin/campaign?client=${nextClientId}&step=${nextStep}`, { scroll: false });
  }

  function handleSelectClient(nextClientId: string) {
    setClientId(nextClientId);
    setChosenStep(null);
    router.replace(`/admin/campaign?client=${nextClientId}`, { scroll: false });
  }

  function handleSelectStep(nextStep: InPlaceStep) {
    setChosenStep(nextStep);
    syncUrl(selectedClient.id, nextStep);
  }

  const stepState = (index: number): Step['state'] => {
    if (index < stageIdx) return 'complete';
    return index === stageIdx ? 'current' : 'upcoming';
  };

  const inboxHref = conversation ? `/admin/inbox?conversation=${conversation.id}` : '/admin/inbox';

  const steps: Step[] = [
    {
      label: t('steps.chat'),
      state: stepState(0),
      href: inboxHref,
      selected: false,
    },
    {
      label: t('steps.brief'),
      state: stepState(1),
      selected: activeStep === 'brief',
      onClick: () => handleSelectStep('brief'),
    },
    {
      label: t('steps.budget'),
      state: stepState(2),
      selected: activeStep === 'budget',
      onClick: () => handleSelectStep('budget'),
    },
    {
      label: t('steps.creatives'),
      state: stepState(3),
      selected: activeStep === 'creatives',
      onClick: () => handleSelectStep('creatives'),
    },
    {
      label: t('steps.live'),
      state: stepState(4),
      selected: activeStep === 'live',
      onClick: () => handleSelectStep('live'),
    },
  ];

  async function handleGeneratePlan() {
    if (!run || generatingPlan) return;
    setGeneratingPlan(true);
    try {
      await generatePlan({ runId: run.id });
    } catch {
      toast.error(plannerT('generateError'));
    } finally {
      setGeneratingPlan(false);
    }
  }

  async function handleGenerateCreatives() {
    if (!run || generatingCreatives) return;
    setGeneratingCreatives(true);
    try {
      await generateCreatives({ runId: run.id });
    } catch {
      toast.error(studioT('generateError'));
    } finally {
      setGeneratingCreatives(false);
    }
  }

  async function handlePublish() {
    if (!run || publishing) return;
    setPublishing(true);
    try {
      await publishCampaign({ runId: run.id });
      toast.success(t('publishedToast'));
    } catch {
      toast.error(t('publishError'));
    } finally {
      setPublishing(false);
    }
  }

  const ctr = metrics ? clickThroughRate(metrics) : null;
  const cpc = metrics ? costPerClick(metrics) : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Client selector & run status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={selectedClient.id} onValueChange={handleSelectClient}>
            <SelectTrigger aria-label={t('selectClient')} className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {clients.map((client) => (
                <SelectItem key={client.id} value={client.id}>
                  {client.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {run ? (
            <Badge variant="neutral">{t('runBadge', { number: run.number })}</Badge>
          ) : (
            <Badge variant="neutral">{labels('runStage.none')}</Badge>
          )}
          <Badge variant={meta.status === 'connected' ? 'success' : 'neutral'}>
            {labels(`metaStatus.${meta.status}`)}
          </Badge>
        </div>
        <Link
          href={`/admin/clients/${selectedClient.id}`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('openClient')}
        </Link>
      </div>

      {/* 5-step horizontal stepper card */}
      <section
        aria-labelledby="campaign-progress-title"
        className="flex flex-col gap-6 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="campaign-progress-title" className="text-sm font-semibold text-card-foreground">
            {t('progressTitle')}
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {t('progressSummary', {
              step: t(`steps.${activeStep}`),
              client: selectedClient.name,
            })}
          </p>
        </div>
        <Stepper steps={steps} />
      </section>

      {/* In-place stage section */}
      <section aria-label={t(`steps.${activeStep}`)} className="flex flex-col gap-4">
        {activeStep === 'brief' ? (
          brief && run ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <CardTitle>
                      <h2>{t('briefHeading', { version: brief.version })}</h2>
                    </CardTitle>
                    <ApprovalStatusBadge status={brief.status} />
                  </div>
                  <Link
                    href={`/admin/briefs/${brief.id}`}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {t('openFullBrief')}
                  </Link>
                </div>
                <CardDescription>{selectedClient.name}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <DetailField label={briefT('fields.offer')}>{brief.offer}</DetailField>
                  <DetailField label={briefT('fields.goal')}>{brief.goal}</DetailField>
                  <DetailField label={briefT('fields.areas')}>
                    {brief.audience.areas.join(', ')}
                  </DetailField>
                  <DetailField label={briefT('fields.ageRange')}>
                    {briefT('fields.ageValue', brief.audience.ageRange)}
                  </DetailField>
                  <DetailField label={briefT('fields.budget')}>
                    <Money amount={brief.budget} />
                  </DetailField>
                  <DetailField label={briefT('fields.duration')}>
                    {briefT('fields.durationValue', { days: brief.durationDays })}
                  </DetailField>
                  <DetailField label={briefT('fields.tone')}>{brief.tone}</DetailField>
                  <DetailField label={briefT('fields.keyMessage')} className="sm:col-span-2">
                    {brief.keyMessage}
                  </DetailField>
                </dl>

                {brief.status === 'staff_review' ? (
                  <StaffReviewActions
                    internallyApproved={isStaffInternallyApproved(brief)}
                    sendTitle={briefT('approveTitle')}
                    sendDescription={briefT('approveDescription', {
                      client: selectedClient.name,
                      version: brief.version,
                    })}
                    sentMessage={briefT('approved')}
                    sendErrorMessage={briefT('approveError')}
                    onInternalApprove={() => internalApproveBrief({ runId: run.id })}
                    onSendToClient={() => approveBrief({ runId: run.id, side: 'staff' })}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {brief.status === 'client_review'
                      ? briefT('waitingClient')
                      : briefT('approvedByClient')}
                  </p>
                )}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              icon={FileText}
              title={t('noBriefTitle')}
              description={t('noBriefDescription')}
              action={
                <Link href={inboxHref} className={buttonVariants({ variant: 'outline' })}>
                  {t('goToInbox')}
                </Link>
              }
            />
          )
        ) : null}

        {activeStep === 'budget' ? (
          plan && run ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <CardTitle>
                      <h2>{plannerT('planTitle', { version: plan.version })}</h2>
                    </CardTitle>
                    <ApprovalStatusBadge status={plan.status} />
                  </div>
                </div>
                <CardDescription>
                  {plannerT('totalLine', {
                    amount: formatBdt(plan.total),
                    days: plan.durationDays,
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <Table label={plannerT('splitLabel')}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{plannerT('placement')}</TableHead>
                      <TableHead className="text-right">{plannerT('amount')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plan.allocations.map((line) => (
                      <TableRow key={line.placement}>
                        <TableCell>{labels(`placement.${line.placement}`)}</TableCell>
                        <TableCell className="text-right">
                          <Money amount={line.amount} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="text-sm">{plannerT('expectedLine', plan.expectedResults.messages)}</p>

                {plan.status === 'staff_review' ? (
                  <StaffReviewActions
                    internallyApproved={isStaffInternallyApproved(plan)}
                    sendTitle={plannerT('approveTitle')}
                    sendDescription={plannerT('approveDescription', {
                      client: selectedClient.name,
                      version: plan.version,
                    })}
                    sentMessage={plannerT('approved')}
                    sendErrorMessage={plannerT('approveError')}
                    onInternalApprove={() => internalApprovePlan({ runId: run.id })}
                    onSendToClient={() => approvePlan({ runId: run.id, side: 'staff' })}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {plan.status === 'client_review'
                      ? plannerT('waitingClient')
                      : t('budgetApproved')}
                  </p>
                )}
              </CardContent>
            </Card>
          ) : run && brief?.status === 'approved' ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t('steps.budget')}</h2>
                </CardTitle>
                <CardDescription>{plannerT('generateDescription')}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-start gap-4">
                <Button loading={generatingPlan} onClick={() => void handleGeneratePlan()}>
                  {generatingPlan ? plannerT('generating') : plannerT('generate')}
                </Button>
                {generatingPlan ? <LoadingState label={plannerT('generating')} /> : null}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              icon={PiggyBank}
              title={t('noBudgetTitle')}
              description={t('noBudgetDescription')}
            />
          )
        ) : null}

        {activeStep === 'creatives' ? (
          creativeSet && run ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-3">
                  <CardTitle>
                    <h2>{studioT('setTitle', { version: creativeSet.version })}</h2>
                  </CardTitle>
                  <ApprovalStatusBadge status={creativeSet.status} />
                </div>
                <CardDescription>{selectedClient.name}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <ul
                  aria-label={studioT('creativesLabel', { version: creativeSet.version })}
                  className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4"
                >
                  {creativeSet.creatives.map((creative) => (
                    <li key={creative.id} className="flex flex-col gap-2">
                      <CreativePreview creative={creative} />
                      {creativeSet.status === 'staff_review' ? (
                        <div className="flex flex-col gap-2">
                          <EditCreativeDialog runId={run.id} creative={creative} />
                          <RegenerateCreativeDialog runId={run.id} creative={creative} />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>

                {creativeSet.status === 'staff_review' ? (
                  <StaffReviewActions
                    internallyApproved={isStaffInternallyApproved(creativeSet)}
                    sendTitle={studioT('approveTitle')}
                    sendDescription={studioT('approveDescription', {
                      client: selectedClient.name,
                      version: creativeSet.version,
                    })}
                    sentMessage={studioT('approved')}
                    sendErrorMessage={studioT('approveError')}
                    onInternalApprove={() => internalApproveCreatives({ runId: run.id })}
                    onSendToClient={() => approveCreatives({ runId: run.id, side: 'staff' })}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {creativeSet.status === 'client_review'
                      ? studioT('waitingClient')
                      : t('creativesApproved')}
                  </p>
                )}
              </CardContent>
            </Card>
          ) : run && plan?.status === 'approved' ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t('steps.creatives')}</h2>
                </CardTitle>
                <CardDescription>{studioT('generateDescription')}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-start gap-4">
                <Button
                  loading={generatingCreatives}
                  onClick={() => void handleGenerateCreatives()}
                >
                  {generatingCreatives ? studioT('generating') : studioT('generate')}
                </Button>
                {generatingCreatives ? <LoadingState label={studioT('generating')} /> : null}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              icon={Images}
              title={t('noCreativesTitle')}
              description={t('noCreativesDescription')}
            />
          )
        ) : null}

        {activeStep === 'live' ? (
          campaign ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <CardTitle>
                      <h2>{campaign.name}</h2>
                    </CardTitle>
                    <CampaignStatusBadge status={campaign.status} />
                  </div>
                  <Link
                    href={`/admin/campaigns/${campaign.id}`}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {t('openCampaignDetail')}
                  </Link>
                </div>
                <CardDescription>
                  {t('publishedLine', {
                    date: format.dateTime(new Date(campaign.publishedAt), { dateStyle: 'medium' }),
                    budget: formatBdt(campaign.budget),
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                {metrics ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <MetricTile
                      label={t('metrics.spend')}
                      value={<Money amount={metrics.spend} />}
                    />
                    <MetricTile
                      label={t('metrics.impressions')}
                      value={format.number(metrics.impressions)}
                    />
                    <MetricTile label={t('metrics.clicks')} value={format.number(metrics.clicks)} />
                    <MetricTile
                      label={t('metrics.ctr')}
                      value={ctr === null ? '—' : format.number(ctr, PERCENT)}
                    />
                    <MetricTile
                      label={t('metrics.cpc')}
                      value={cpc === null ? '—' : <Money amount={cpc} />}
                    />
                    <MetricTile
                      label={t('metrics.messages')}
                      value={format.number(metrics.messages)}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('liveWaitingResults')}</p>
                )}

                {insight ? (
                  <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-4 text-sm">
                    <p className="font-medium text-foreground">{t('insightsTitle')}</p>
                    <p className="text-muted-foreground">{insight.summary}</p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : run && creativeSet?.status === 'approved' ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t('readyToPublishTitle')}</h2>
                </CardTitle>
                <CardDescription>
                  {meta.status === 'connected'
                    ? t('readyToPublishDescription', {
                        account: meta.adAccountName,
                        page: meta.pageName,
                      })
                    : t('metaBlockedDescription')}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {meta.status === 'connected' ? (
                  <Button loading={publishing} onClick={() => void handlePublish()}>
                    <Send aria-hidden="true" className="size-4" />
                    {t('publishToMeta')}
                  </Button>
                ) : (
                  <Badge variant="warning">{t('waitingForMeta')}</Badge>
                )}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              icon={Megaphone}
              title={t('noLiveTitle')}
              description={t('noLiveDescription')}
            />
          )
        ) : null}
      </section>
    </div>
  );
}
