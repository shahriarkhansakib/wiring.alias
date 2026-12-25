'use client';

import { CAMPAIGN_STEPS, type CampaignStep } from '@alias/contracts';
import { ArrowLeft, FileText, Images, Megaphone, PiggyBank } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { ClientCampaignBriefStep } from './client-campaign-brief-step';
import { ClientCampaignBudgetStep } from './client-campaign-budget-step';
import { ClientCampaignCreativesStep } from './client-campaign-creatives-step';
import { ClientCampaignLiveStep } from './client-campaign-live-step';

const _STEP_ICON = {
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
