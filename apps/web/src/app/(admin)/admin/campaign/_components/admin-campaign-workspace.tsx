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
import {
  type AdminCampaignListItem,
  fetchAdminCampaign,
  parseCampaignStep,
  stepIndexFor,
} from '@/lib/admin-campaigns-api';

type WorkspaceState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'ready'; item: AdminCampaignListItem };

/**
 * Admin Campaign four-step workspace (`/admin/campaign?organisation=...&campaign=...`):
 * - Loads the campaign from the API and lands on `campaign.step` (unless `?step=` is specified).
 * - Renders the 4-step horizontal stepper (`Brief` → `Budget` → `Creatives` → `Live`).
 * - Step contents render clean empty states until B3 wires real brief/budget/creatives tables.
 */
export function AdminCampaignWorkspace({
  organisationId,
  campaignId,
  initialStep,
}: {
  organisationId: string | null;
  campaignId: string;
  initialStep: string | null;
}) {
  const t = useTranslations('adminCampaignWorkspace');
  const titleT = useTranslations('screens.titles');
  const format = useFormatter();
  const router = useRouter();

  const [state, setState] = useState<WorkspaceState>({ status: 'loading' });
  const [chosenStep, setChosenStep] = useState<CampaignStep | null>(() =>
    parseCampaignStep(initialStep),
  );

  const requestCounterRef = useRef(0);

  useEffect(() => {
    setChosenStep(parseCampaignStep(initialStep));
  }, [initialStep]);

  const loadCampaign = useCallback(async () => {
    const requestId = ++requestCounterRef.current;
    setState({ status: 'loading' });
    try {
      const item = await fetchAdminCampaign({ organisationId, campaignId });
      if (requestId !== requestCounterRef.current) return;
      if (!item) {
        setState({ status: 'not_found' });
        return;
      }
      setState({ status: 'ready', item });
    } catch {
      if (requestId !== requestCounterRef.current) return;
      setState({ status: 'error' });
    }
  }, [organisationId, campaignId]);

  useEffect(() => {
    void loadCampaign();
    return () => {
      requestCounterRef.current += 1;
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
    router.replace(
      `/admin/campaign?organisation=${organisation.id}&campaign=${campaign.id}&step=${nextStep}`,
      { scroll: false },
    );
  }

  const steps: Step[] = CAMPAIGN_STEPS.map((step, index) => ({
    label: t(`steps.${step}`),
    state: index < currentIdx ? 'complete' : index === currentIdx ? 'current' : 'upcoming',
    selected: activeStep === step,
    onClick: () => handleSelectStep(step),
  }));

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/campaign"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        <span>{t('backToAllCampaigns')}</span>
      </Link>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}</h1>
        <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{organisation.name}</span>
          <Badge variant="neutral" className="tabular-nums">
            {t('runBadge', { number: campaign.number })}
          </Badge>
          <Badge variant={campaign.step === 'live' ? 'success' : 'neutral'}>
            {t(`steps.${campaign.step}`)}
          </Badge>
          <span className="tabular-nums">
            {t('startedLine', {
              date: format.dateTime(new Date(campaign.startedAt), { dateStyle: 'medium' }),
            })}
          </span>
        </div>
      </div>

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
              client: organisation.name,
            })}
          </p>
        </div>
        <Stepper steps={steps} />
      </section>

      <section aria-label={t(`steps.${activeStep}`)} className="flex flex-col gap-4">
        {activeStep === 'brief' ? (
          <EmptyState
            icon={FileText}
            title={t('noBriefTitle')}
            description={t('noBriefDescription')}
          />
        ) : null}

        {activeStep === 'budget' ? (
          <EmptyState
            icon={PiggyBank}
            title={t('noBudgetTitle')}
            description={t('noBudgetDescription')}
          />
        ) : null}

        {activeStep === 'creatives' ? (
          <EmptyState
            icon={Images}
            title={t('noCreativesTitle')}
            description={t('noCreativesDescription')}
          />
        ) : null}

        {activeStep === 'live' ? (
          <EmptyState
            icon={Megaphone}
            title={t('noLiveTitle')}
            description={t('noLiveDescription')}
          />
        ) : null}
      </section>
    </div>
  );
}
