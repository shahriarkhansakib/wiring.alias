'use client';

import { CAMPAIGN_STEPS, type CampaignStep } from '@alias/contracts';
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
  type AdminCampaignItem,
  adminCampaignHref,
  fetchAdminCampaign,
  parseCampaignStep,
  stepIndexFor,
} from '@/lib/admin-campaigns-api';
import { AdminCampaignBriefStep } from './admin-campaign-brief-step';
import { AdminCampaignBudgetStep } from './admin-campaign-budget-step';
import { AdminCampaignCreativesStep } from './admin-campaign-creatives-step';

const STEP_ICON = {
  brief: FileText,
  budget: PiggyBank,
  creatives: Images,
  live: Megaphone,
} as const;

type WorkspaceState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'ready'; item: AdminCampaignItem };

/**
 * Admin Campaign four-step workspace (`/admin/campaign?organisation=<id>&campaign=<id>`) wired
 * to the real REST API:
 * - Shows exactly the four steps from `CAMPAIGN_STEPS` (`Brief`, `Budget`, `Creatives`, `Live`).
 * - Lands on `campaign.step` (unless `?step=` is specified).
 * - Owns the page `<h1>` directly (or delegates to `PageNotFound` for missing/invalid ids).
 * - Renders clean empty states with zero demo content until B3 wires step contents.
 */
export function AdminCampaignWorkspace({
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
  const t = useTranslations('adminCampaignWorkspace');
  const titleT = useTranslations('screens.titles');
  const format = useFormatter();
  const router = useRouter();

  const [state, setState] = useState<WorkspaceState>({ status: 'loading' });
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
      const item = await fetchAdminCampaign({ organisationId, campaignId });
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
        <h1 className="text-2xl font-semibold tracking-tight">
          {titleT('adminCampaignWorkspace')}
        </h1>
        <LoadingState />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          {titleT('adminCampaignWorkspace')}
        </h1>
        <ErrorState message={t('workspace.loadError')} onRetry={() => void loadCampaign()} />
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
    router.replace(
      adminCampaignHref({
        organisationId: organisation.id,
        campaignId: campaign.id,
        step: nextStep,
      }),
      { scroll: false },
    );
  }

  const steps: Step[] = CAMPAIGN_STEPS.map((stepId, index) => ({
    label: t(`steps.${stepId}`),
    state: index < currentIdx ? 'complete' : index === currentIdx ? 'current' : 'upcoming',
    selected: activeStep === stepId,
    onClick: () => handleSelectStep(stepId),
  }));

  const StepIcon = STEP_ICON[activeStep];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <Link
          href="/admin/campaign"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{t('backToAllCampaigns')}</span>
        </Link>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight">
            {campaign.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{organisation.name}</span>
            <Badge variant="neutral">{t('runBadge', { number: campaign.number })}</Badge>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('workspace.started', {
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
                client: organisation.name,
                step: t(`steps.${activeStep}`),
              })}
            </p>
          </div>
          <Stepper steps={steps} />
        </CardContent>
      </Card>

      {/* Active Step Content — Brief, Budget, and Creatives wired to real API */}
      <section aria-label={t(`steps.${activeStep}`)}>
        {activeStep === 'brief' ? (
          <AdminCampaignBriefStep organisation={organisation} campaign={campaign} />
        ) : activeStep === 'budget' ? (
          <AdminCampaignBudgetStep
            organisation={organisation}
            campaign={campaign}
            selectedPlanId={selectedPlanId}
          />
        ) : activeStep === 'creatives' ? (
          <AdminCampaignCreativesStep organisation={organisation} campaign={campaign} />
        ) : (
          <EmptyState
            icon={StepIcon}
            title={t(`workspace.emptySteps.${activeStep}.title`)}
            description={t(`workspace.emptySteps.${activeStep}.description`)}
          />
        )}
      </section>
    </div>
  );
}
