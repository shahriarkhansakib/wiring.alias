'use client';

import type { BudgetPlanDto, CampaignDto, CampaignStep, Organisation } from '@alias/contracts';
import { Hourglass } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { WaitingState } from '@/app/(client)/app/_components/run-states';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import {
  answeredPlanChangeRequestForVersion,
  approvePlan,
  fetchPlanVersions,
  latestPlanVersion,
  orderPlanVersionsNewestFirst,
  PlansApiError,
  requestPlanChanges,
} from '@/lib/plans-api';
import { PlanDetails, type PlanDetailsViewModel } from './plan-details';
import { RequestChangesDialog } from './request-changes-dialog';

type ClientBudgetLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; versions: BudgetPlanDto[] };

function toPlanViewModel(plan: BudgetPlanDto): PlanDetailsViewModel {
  return {
    total: plan.totalPoisha,
    durationDays: plan.durationDays,
    allocations: plan.allocations,
    expectedResults: plan.expectedResults,
    researchSummary: plan.researchSummary,
  };
}

/**
 * Budget step inside `/app/campaigns/[id]`:
 * respects Q1 (`staff_review` never returned), renders the shared `PlanDetails` breakdown for
 * `client_review`/`approved`/`changes_requested`, supports approval advancing stage to `'creatives'`
 * and required-comment change requests, and shows immutable older versions with links to latest.
 */
export function ClientCampaignBudgetStep({
  organisation,
  campaign,
  selectedPlanId,
  onApproved,
  onSelectStep,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
  selectedPlanId?: string | null;
  onApproved: () => Promise<void> | void;
  onSelectStep: (step: CampaignStep) => void;
}) {
  const t = useTranslations('clientPlan');
  const workspaceT = useTranslations('clientCampaignWorkspace');
  const runT = useTranslations('clientRun');
  const [state, setState] = useState<ClientBudgetLoadState>({ status: 'loading' });
  const reqRef = useRef(0);

  const loadVersions = useCallback(
    async (silent = false) => {
      const reqId = ++reqRef.current;
      if (!silent) {
        setState({ status: 'loading' });
      }
      try {
        const res = await fetchPlanVersions(organisation.id, campaign.id);
        if (reqId !== reqRef.current) return;
        setState({ status: 'ready', versions: res.items });
      } catch {
        if (reqId !== reqRef.current) return;
        setState({ status: 'error' });
      }
    },
    [organisation.id, campaign.id],
  );

  useEffect(() => {
    void loadVersions(false);
    return () => {
      reqRef.current += 1;
    };
  }, [loadVersions]);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadVersions(false)} />;
  }

  const { versions } = state;
  const latest = latestPlanVersion(versions);

  if (!latest) {
    return (
      <EmptyState
        icon={Hourglass}
        title={workspaceT('emptySteps.budget.title')}
        description={t('waiting')}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/app" className={buttonVariants({ variant: 'outline' })}>
              {runT('backHome')}
            </Link>
            <Link href="/app/chat" className={buttonVariants({ variant: 'outline' })}>
              {runT('askInChat')}
            </Link>
          </div>
        }
      />
    );
  }

  const displayed =
    (selectedPlanId ? versions.find((v) => v.id === selectedPlanId) : null) ?? latest;
  const isLatest = latest.id === displayed.id;
  const ordered = orderPlanVersionsNewestFirst(versions);
  const answeredComment = isLatest
    ? answeredPlanChangeRequestForVersion(versions, displayed)
    : null;
  const latestHref = `/app/campaigns/${campaign.id}?org=${organisation.id}&step=budget&plan=${latest.id}`;

  return (
    <div className="flex flex-col gap-6">
      {isLatest && displayed.status === 'changes_requested' ? (
        <WaitingState description={t('waitingUpdate')} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <ApprovalStatusBadge status={displayed.status} />
          <p className="text-sm text-muted-foreground">
            {t('versionLine', { version: displayed.version })}
          </p>
        </div>
        {!isLatest ? (
          <Link href={latestHref} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('openLatestVersion', { version: latest.version })}
          </Link>
        ) : null}
      </div>

      {!isLatest ? (
        <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          {t('olderVersionNotice', { version: displayed.version })}
        </p>
      ) : null}

      {displayed.status === 'changes_requested' && displayed.clientComment ? (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          <p className="font-medium text-foreground">{t('yourComment')}</p>
          <blockquote className="mt-1 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground">
            {displayed.clientComment}
          </blockquote>
        </div>
      ) : answeredComment ? (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          <p className="font-medium text-foreground">{t('updatedFromNote')}</p>
          <p className="text-muted-foreground">{answeredComment}</p>
        </div>
      ) : null}

      <PlanDetails plan={toPlanViewModel(displayed)} />

      {isLatest && displayed.status === 'client_review' ? (
        <div className="flex flex-wrap items-center gap-3">
          <ApproveDialog
            label={t('approve')}
            title={t('approveTitle')}
            description={t('approveDescription')}
            confirmLabel={t('approveConfirm')}
            doneMessage={t('approved')}
            errorMessage={t('approveError')}
            onApprove={async () => {
              await approvePlan(organisation.id, displayed.id);
              await loadVersions(true);
              await onApproved();
            }}
          />
          <RequestChangesDialog
            namespace="clientPlan.requestChanges"
            disableWhenBlank
            onErrorMessage={(error) => {
              if (error instanceof PlansApiError) {
                if (error.status === 400) return t('requestChanges.validationError');
                if (error.status === 409) return t('requestChanges.conflictError');
              }
              return null;
            }}
            onSubmit={async (comment) => {
              await requestPlanChanges(organisation.id, displayed.id, { comment });
              await loadVersions(true);
            }}
          />
        </div>
      ) : isLatest && displayed.status === 'approved' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{t('approvedStatus')}</p>
          <Button type="button" onClick={() => onSelectStep('creatives')}>
            {t('nextStep')}
          </Button>
        </div>
      ) : null}

      {ordered.length > 1 ? (
        <section aria-labelledby="plan-earlier-versions" className="flex flex-col gap-3">
          <h2 id="plan-earlier-versions" className="text-sm font-medium text-muted-foreground">
            {t('earlierVersions')}
          </h2>
          {ordered.map((versionItem) => {
            const isNewest = versionItem.id === latest.id;
            const isViewing = versionItem.id === displayed.id;
            return (
              <Card key={versionItem.id}>
                <CardContent className="flex flex-col gap-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {t('versionTitle', { version: versionItem.version })}
                      </span>
                      <ApprovalStatusBadge status={versionItem.status} />
                      {isNewest ? <Badge variant="info">{t('latestBadge')}</Badge> : null}
                    </div>
                    {!isViewing ? (
                      <Link
                        href={`/app/campaigns/${campaign.id}?org=${organisation.id}&step=budget&plan=${versionItem.id}`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        {t('inspectVersion')}
                      </Link>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    <Money amount={versionItem.totalPoisha} /> ·{' '}
                    {t('durationValue', { days: versionItem.durationDays })}
                  </p>
                  {versionItem.clientComment ? (
                    <p className="text-xs text-muted-foreground">{versionItem.clientComment}</p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
