'use client';

import {
  CAMPAIGN_STEPS,
  type Campaign,
  type CampaignStep,
  type ClientOrganisation,
  mapRunStageToStep,
  type Run,
} from '@alias/contracts';
import { ArrowLeft, FileText, Images, Megaphone, PiggyBank } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { PageNotFound } from '@/components/shell/page-not-found';
import { type Step, Stepper } from '@/components/stepper';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  type ClientCampaignItem,
  fetchClientCampaign,
  parseCampaignStep,
  stepIndexFor,
} from '@/lib/client-campaigns-api';
import { getCampaign, getCampaignForRun } from '@/lib/data/campaigns';
import { getOrganisation } from '@/lib/data/organisations';
import { getCurrentRun, getRun } from '@/lib/data/runs';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { ClientCampaign } from '../[id]/_components/client-campaign';
import { ClientBrief } from './client-brief';
import { ClientCampaignBriefStep } from './client-campaign-brief-step';
import { ClientCampaignBudgetStep } from './client-campaign-budget-step';
import { ClientCampaignCreativesStep } from './client-campaign-creatives-step';
import { ClientCampaignLiveStep } from './client-campaign-live-step';
import { ClientCreatives } from './client-creatives';
import { ClientPlan } from './client-plan';

const STEP_ICON = {
  brief: FileText,
  budget: PiggyBank,
  creatives: Images,
  live: Megaphone,
} as const;

type ApiWorkspaceState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'ready'; item: ClientCampaignItem };

/**
 * Client Campaign four-step workspace (`/app/campaigns/[id]`) wired to the real REST API:
 * - Shows exactly the four steps from `CAMPAIGN_STEPS` (`Brief`, `Budget`, `Creatives`, `Live`).
 * - Lands on `campaign.step` (unless `?step=` is specified).
 * - Renders clean empty / "waiting for Alias" states for every step — zero demo content.
 */
export function ClientCampaignWorkspace({
  campaignId,
  organisationId,
  initialStep,
  selectedPlanId,
}: {
  campaignId: string;
  organisationId?: string | null;
  initialStep?: string | null;
  selectedPlanId?: string | null;
}) {
  const t = useTranslations('clientCampaignWorkspace');
  const titleT = useTranslations('screens.titles');
  const format = useFormatter();
  const router = useRouter();

  const [state, setState] = useState<ApiWorkspaceState>({ status: 'loading' });
  const [chosenStep, setChosenStep] = useState<CampaignStep | null>(() =>
    parseCampaignStep(initialStep),
  );
  const reqRef = useRef(0);

  useEffect(() => {
    setChosenStep(parseCampaignStep(initialStep));
  }, [initialStep]);

  const loadCampaign = useCallback(async () => {
    const reqId = ++reqRef.current;
    setState({ status: 'loading' });
    try {
      const item = await fetchClientCampaign({ organisationId, campaignId });
      if (reqId !== reqRef.current) return;
      if (!item) {
        setState({ status: 'not_found' });
        return;
      }
      setState({ status: 'ready', item });
    } catch {
      if (reqId !== reqRef.current) return;
      setState({ status: 'error' });
    }
  }, [organisationId, campaignId]);

  useEffect(() => {
    void loadCampaign();
    return () => {
      reqRef.current += 1;
    };
  }, [loadCampaign]);

  if (state.status === 'loading') {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{titleT('appCampaign')}</h1>
        <LoadingState />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{titleT('appCampaign')}</h1>
        <ErrorState message={t('loadError')} onRetry={() => void loadCampaign()} />
      </div>
    );
  }

  if (state.status === 'not_found') {
    return <PageNotFound />;
  }

  const { organisation, campaign } = state.item;
  const activeStep = chosenStep ?? campaign.step;
  const currentIdx = stepIndexFor(campaign.step);

  function handleSelectStep(nextStep: CampaignStep) {
    setChosenStep(nextStep);
    router.replace(`/app/campaigns/${campaign.id}?org=${organisation.id}&step=${nextStep}`, {
      scroll: false,
    });
  }

  const steps: Step[] = CAMPAIGN_STEPS.map((stepId, index) => ({
    label: t(`steps.${stepId}`),
    state: index < currentIdx ? 'complete' : index === currentIdx ? 'current' : 'upcoming',
    selected: activeStep === stepId,
    onClick: () => handleSelectStep(stepId),
  }));

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <Link
          href={`/app/campaigns?org=${organisation.id}`}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{t('backToCampaigns')}</span>
        </Link>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight">
            {campaign.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{organisation.name}</span>
            <Badge variant="neutral">{t('runBadge', { number: campaign.number })}</Badge>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('started', {
                date: format.dateTime(new Date(campaign.startedAt), { dateStyle: 'medium' }),
              })}
            </span>
          </div>
        </div>
      </div>

      {/* 4-Step Progress Bar (Brief, Budget, Creatives, Live) */}
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-card-foreground">{t('progressTitle')}</h2>
            <p className="text-xs text-muted-foreground">
              {t('progressSummary', {
                workspace: organisation.name,
                step: t(`steps.${activeStep}`),
              })}
            </p>
          </div>
          <Stepper steps={steps} />
        </CardContent>
      </Card>

      {/* Active Step Content — Brief, Budget, and Creatives wired to real API */}
      {activeStep === 'brief' ? (
        <ClientCampaignBriefStep
          organisation={organisation}
          campaign={campaign}
          onApproved={loadCampaign}
          onSelectStep={handleSelectStep}
        />
      ) : activeStep === 'budget' ? (
        <ClientCampaignBudgetStep
          organisation={organisation}
          campaign={campaign}
          selectedPlanId={selectedPlanId}
          onApproved={loadCampaign}
          onSelectStep={handleSelectStep}
        />
      ) : activeStep === 'creatives' ? (
        <ClientCampaignCreativesStep
          organisation={organisation}
          campaign={campaign}
          onApproved={loadCampaign}
          onSelectStep={handleSelectStep}
        />
      ) : (
        <ClientCampaignLiveStep
          organisation={organisation}
          campaign={campaign}
          onChanged={loadCampaign}
        />
      )}
    </div>
  );
}

// ── Legacy Demo Workspace (for mock-store slug links until B3 replaces them) ────────────────

type DemoBundle = {
  organisation: ClientOrganisation;
  run: Run | null;
  campaign: Campaign | null;
};

async function readDemoWorkspace(input: {
  campaignId?: string;
  organisationId?: string;
  runId?: string;
}): Promise<DemoBundle | null> {
  if (input.campaignId) {
    const campaign = await getCampaign(input.campaignId);
    if (!campaign) return null;
    const [organisation, run] = await Promise.all([
      getOrganisation(campaign.organisationId),
      getRun(campaign.runId),
    ]);
    if (!organisation) return null;
    return { organisation, run, campaign };
  }

  const session = await getSession();
  const orgId = input.organisationId ?? session.selectedOrganisationId;
  if (!orgId) return null;
  if (input.organisationId && input.organisationId !== session.selectedOrganisationId) {
    await selectOrganisation({ organisationId: input.organisationId });
  }

  const [organisation, run] = await Promise.all([
    getOrganisation(orgId),
    input.runId ? getRun(input.runId) : getCurrentRun(orgId),
  ]);
  if (!organisation) return null;
  const campaign = run ? await getCampaignForRun(run.id) : null;
  return { organisation, run, campaign };
}

/**
 * Legacy demo-store 4-step workspace for non-UUID demo slugs (`campaign-1`, `org-kanchan-*`)
 * used by the still-mocked brief/plan/creatives/results flows until B3 migrates them.
 */
export function DemoClientCampaignWorkspace({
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
  const router = useRouter();
  const query = useDemoQuery(
    () => readDemoWorkspace({ campaignId, organisationId, runId }),
    [campaignId, organisationId, runId],
  );
  const [chosenStep, setChosenStep] = useState<CampaignStep | null>(() =>
    parseCampaignStep(initialStep),
  );

  useEffect(() => {
    setChosenStep(parseCampaignStep(initialStep));
  }, [initialStep]);

  if (query.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={query.retry} />;
  }
  if (query.status === 'loading' || query.data === null) {
    return <LoadingState />;
  }

  const { organisation, run, campaign } = query.data;
  const currentStep: CampaignStep = campaign
    ? 'live'
    : run
      ? mapRunStageToStep(run.stage)
      : 'brief';
  const activeStep = chosenStep ?? currentStep;
  const currentIdx = stepIndexFor(currentStep);

  function handleSelectStep(nextStep: CampaignStep) {
    setChosenStep(nextStep);
    const base = campaignId
      ? `/app/campaigns/${campaignId}`
      : `/app/campaigns?org=${organisation.id}`;
    const sep = base.includes('?') ? '&' : '?';
    router.replace(`${base}${sep}step=${nextStep}`, { scroll: false });
  }

  const steps: Step[] = CAMPAIGN_STEPS.map((stepId, index) => ({
    label: t(`steps.${stepId}`),
    state: index < currentIdx ? 'complete' : index === currentIdx ? 'current' : 'upcoming',
    selected: activeStep === stepId,
    onClick: () => handleSelectStep(stepId),
  }));

  const heading = campaign ? campaign.name : organisation.name;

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
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight">{heading}</h1>
          {run ? <Badge variant="neutral">{t('runBadge', { number: run.number })}</Badge> : null}
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-card-foreground">{t('progressTitle')}</h2>
            <p className="text-xs text-muted-foreground">
              {t('progressSummary', {
                workspace: organisation.name,
                step: t(`steps.${activeStep}`),
              })}
            </p>
          </div>
          <Stepper steps={steps} />
        </CardContent>
      </Card>

      {activeStep === 'brief' ? <ClientBrief /> : null}
      {activeStep === 'budget' ? <ClientPlan /> : null}
      {activeStep === 'creatives' ? <ClientCreatives /> : null}
      {activeStep === 'live' ? (
        campaign ? (
          <ClientCampaign campaignId={campaign.id} embedded />
        ) : (
          <EmptyState
            icon={Megaphone}
            title={t('emptySteps.live.title')}
            description={t('emptySteps.live.description')}
          />
        )
      ) : null}
    </div>
  );
}
