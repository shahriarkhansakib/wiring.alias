'use client';

import type { Campaign, ClientOrganisation, MetaConnection, Run } from '@alias/contracts';
import { ArrowLeft, CheckCircle2, Globe, Megaphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ConnectMetaDialog } from '@/app/(client)/app/settings/_components/connect-meta-dialog';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { type Step, Stepper } from '@/components/stepper';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCampaign, getCampaignForRun } from '@/lib/data/campaigns';
import { getMetaConnection, listMetaAdAccounts, type MetaAdAccount } from '@/lib/data/meta';
import { getOrganisation } from '@/lib/data/organisations';
import { getCurrentRun, getRun } from '@/lib/data/runs';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { ClientCampaign } from '../[id]/_components/client-campaign';
import { ClientBrief } from './client-brief';
import { ClientCreatives } from './client-creatives';
import { ClientPlan } from './client-plan';

type InPlaceStep = 'brief' | 'plan' | 'creatives' | 'meta' | 'live';

function parseStep(value: string | null | undefined): InPlaceStep | null {
  if (
    value === 'brief' ||
    value === 'plan' ||
    value === 'creatives' ||
    value === 'meta' ||
    value === 'live'
  ) {
    return value;
  }
  return null;
}

function defaultStepFor(
  campaign: Campaign | null,
  run: Run | null,
  meta: MetaConnection,
): InPlaceStep {
  if (campaign) return 'live';
  if (!run) return 'brief';
  switch (run.stage) {
    case 'intake':
    case 'brief':
      return 'brief';
    case 'plan':
      return 'plan';
    case 'creatives':
      return 'creatives';
    case 'publishing':
      return meta.status === 'connected' ? 'live' : 'meta';
    case 'live':
    case 'results':
      return 'live';
  }
}

/** Index into the 6-step bar: 0 Chat, 1 Brief, 2 Budget plan, 3 Creatives, 4 Connect Meta, 5 Live. */
function activeStageIndex(
  run: Run | null,
  meta: MetaConnection,
  campaign: Campaign | null,
): number {
  if (campaign || run?.stage === 'live' || run?.stage === 'results') return 5;
  if (!run || run.stage === 'intake') return 0;
  if (run.stage === 'brief') return 1;
  if (run.stage === 'plan') return 2;
  if (run.stage === 'creatives') return 3;
  if (run.stage === 'publishing') return meta.status === 'connected' ? 5 : 4;
  return 0;
}

type WorkspaceBundle = {
  organisation: ClientOrganisation;
  run: Run | null;
  campaign: Campaign | null;
  meta: MetaConnection;
  metaAccounts: MetaAdAccount[];
};

async function readClientCampaignWorkspace(input: {
  campaignId?: string;
  organisationId?: string;
  runId?: string;
}): Promise<WorkspaceBundle | null> {
  if (input.campaignId) {
    const campaign = await getCampaign(input.campaignId);
    if (!campaign) return null;
    const [organisation, run, meta, metaAccounts] = await Promise.all([
      getOrganisation(campaign.organisationId),
      getRun(campaign.runId),
      getMetaConnection(campaign.organisationId),
      listMetaAdAccounts(campaign.organisationId),
    ]);
    if (!organisation) return null;
    return { organisation, run, campaign, meta, metaAccounts };
  }

  const { selectedOrganisationId } = await getSession();
  const targetOrgId = input.organisationId ?? selectedOrganisationId;
  if (!targetOrgId) return null;

  const [organisation, run, meta, metaAccounts] = await Promise.all([
    getOrganisation(targetOrgId),
    input.runId ? getRun(input.runId) : getCurrentRun(targetOrgId),
    getMetaConnection(targetOrgId),
    listMetaAdAccounts(targetOrgId),
  ]);
  if (!organisation) return null;
  const campaign = run ? await getCampaignForRun(run.id) : null;
  return { organisation, run, campaign, meta, metaAccounts };
}

/**
 * Unified 6-stage Client Campaign Workspace (matching the Admin Campaign Workspace UI):
 * - Top header with `← Back to campaigns`, campaign/workspace title, run badge, and Meta badge
 * - 6-step horizontal stepper: `Chat` → `Brief` → `Budget plan` → `Creatives` → `Connect Meta` → `Live`
 *   - Clicking **Chat** navigates to `/app/chat`
 *   - Clicking **Brief**, **Budget plan**, **Creatives**, **Connect Meta**, or **Live** switches
 *     the active section in place.
 */
export function ClientCampaignWorkspace({
  campaignId,
  organisationId,
  runId,
  initialStep,
}: {
  campaignId?: string;
  organisationId?: string;
  runId?: string;
  initialStep?: string | null;
}) {
  const t = useTranslations('clientCampaignWorkspace');
  const format = useFormatter();
  const router = useRouter();

  const [chosenStep, setChosenStep] = useState<InPlaceStep | null>(parseStep(initialStep));

  const query = useDemoQuery(
    () => readClientCampaignWorkspace({ campaignId, organisationId, runId }),
    [campaignId, organisationId, runId],
  );

  const loadedOrgId = query.status === 'success' ? query.data?.organisation.id : null;
  useEffect(() => {
    if (!loadedOrgId) return;
    void getSession().then((session) => {
      if (session.selectedOrganisationId !== loadedOrgId) {
        return selectOrganisation({ organisationId: loadedOrgId });
      }
      return undefined;
    });
  }, [loadedOrgId]);

  if (query.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={query.retry} />;
  }
  if (query.status === 'loading' || query.data === null) return <LoadingState />;

  const { organisation, run, campaign, meta, metaAccounts } = query.data;
  const activeStep = chosenStep ?? defaultStepFor(campaign, run, meta);
  const stageIdx = activeStageIndex(run, meta, campaign);
  const headingTitle = campaign?.name ?? organisation.name;

  function handleSelectStep(nextStep: InPlaceStep) {
    setChosenStep(nextStep);
    if (campaignId) {
      router.replace(`/app/campaigns/${campaignId}?step=${nextStep}`, { scroll: false });
    } else {
      const params = new URLSearchParams({ org: organisation.id, step: nextStep });
      if (run) params.set('run', run.id);
      router.replace(`/app/campaigns?${params.toString()}`, { scroll: false });
    }
  }

  const stepState = (index: number): Step['state'] => {
    if (index < stageIdx) return 'complete';
    return index === stageIdx ? 'current' : 'upcoming';
  };

  const steps: Step[] = [
    {
      label: t('steps.chat'),
      state: stepState(0),
      href: '/app/chat',
    },
    {
      label: t('steps.brief'),
      state: stepState(1),
      selected: activeStep === 'brief',
      onClick: () => handleSelectStep('brief'),
    },
    {
      label: t('steps.plan'),
      state: stepState(2),
      selected: activeStep === 'plan',
      onClick: () => handleSelectStep('plan'),
    },
    {
      label: t('steps.creatives'),
      state: stepState(3),
      selected: activeStep === 'creatives',
      onClick: () => handleSelectStep('creatives'),
    },
    {
      label: t('steps.meta'),
      state: meta.status === 'connected' ? 'complete' : stepState(4),
      selected: activeStep === 'meta',
      onClick: () => handleSelectStep('meta'),
    },
    {
      label: t('steps.live'),
      state: stepState(5),
      selected: activeStep === 'live',
      onClick: () => handleSelectStep('live'),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href="/app/campaigns"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{t('backToCampaigns')}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{headingTitle}</h1>
          {run ? <Badge variant="neutral">{t('runBadge', { number: run.number })}</Badge> : null}
          <Badge variant={meta.status === 'connected' ? 'success' : 'neutral'}>
            {meta.status === 'connected' ? t('metaConnected') : t('metaNotConnected')}
          </Badge>
        </div>
      </div>

      {/* 6-step horizontal stepper card (mirrors Admin Campaign Workspace) */}
      <section
        aria-labelledby="client-campaign-progress-title"
        className="rounded-xl border border-border bg-card p-5"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="client-campaign-progress-title" className="text-sm font-semibold">
            {t('progressTitle')}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t('progressSummary', {
              workspace: organisation.name,
              step: t(`steps.${activeStep}`),
            })}
          </p>
        </div>
        <Stepper steps={steps} />
      </section>

      {/* Active stage content */}
      {activeStep === 'brief' ? <ClientBrief /> : null}
      {activeStep === 'plan' ? <ClientPlan /> : null}
      {activeStep === 'creatives' ? <ClientCreatives /> : null}

      {activeStep === 'meta' ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
                <h2>{t('metaSection.title')}</h2>
              </CardTitle>
              <Badge variant={meta.status === 'connected' ? 'success' : 'neutral'}>
                {meta.status === 'connected' ? t('metaConnected') : t('metaNotConnected')}
              </Badge>
            </div>
            <CardDescription>{t('metaSection.description')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-4 text-sm">
            {meta.status === 'connected' ? (
              <>
                <div className="flex items-center gap-2 text-success">
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                  <span className="font-medium">{t('metaSection.connectedReady')}</span>
                </div>
                <dl className="grid w-full gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-xs text-muted-foreground">{t('metaSection.adAccount')}</dt>
                    <dd className="font-medium text-foreground">
                      {meta.adAccountName} ({meta.adAccountId})
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-xs text-muted-foreground">{t('metaSection.page')}</dt>
                    <dd className="font-medium text-foreground">{meta.pageName}</dd>
                  </div>
                  {meta.connectedAt ? (
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted-foreground">
                        {t('metaSection.connectedAt')}
                      </dt>
                      <dd className="font-medium text-foreground">
                        {format.dateTime(new Date(meta.connectedAt), { dateStyle: 'medium' })}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </>
            ) : (
              <>
                <p className="text-muted-foreground">{t('metaSection.notConnectedHint')}</p>
                <ConnectMetaDialog
                  key={organisation.id}
                  organisationId={organisation.id}
                  accounts={metaAccounts}
                />
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeStep === 'live' ? (
        campaign ? (
          <ClientCampaign campaignId={campaign.id} embedded />
        ) : (
          <EmptyState
            icon={Megaphone}
            title={
              meta.status === 'connected'
                ? t('livePending.publishingTitle')
                : t('livePending.title')
            }
            description={
              meta.status === 'connected'
                ? t('livePending.publishingDescription')
                : t('livePending.description')
            }
          />
        )
      ) : null}
    </div>
  );
}
