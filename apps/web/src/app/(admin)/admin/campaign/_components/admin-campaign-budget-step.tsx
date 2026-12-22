'use client';

import type { BriefDto, BudgetPlanDto, CampaignDto, Organisation } from '@alias/contracts';
import { History, PiggyBank } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import { fetchLatestBrief } from '@/lib/briefs-api';
import {
  answeredPlanChangeRequestForVersion,
  approvePlan,
  fetchPlanVersions,
  generateCampaignPlan,
  isPlanInternallyApproved,
  latestPlanVersion,
  orderPlanVersionsNewestFirst,
  PlansApiError,
} from '@/lib/plans-api';

type BudgetLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; versions: BudgetPlanDto[]; latestBrief: BriefDto | null };

function BudgetPlanDetails({ plan }: { plan: BudgetPlanDto }) {
  const t = useTranslations('adminCampaignWorkspace.workspace.budget');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const research = plan.researchSummary;
  const sections = [
    { key: 'findings', items: research.points },
    { key: 'competitors', items: research.competitorNotes },
    { key: 'assumptions', items: research.assumptions },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">{t('totalLabel')}</dt>
          <dd className="font-medium">
            <Money amount={plan.totalPoisha} />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">{t('durationLabel')}</dt>
          <dd>{t('durationValue', { days: plan.durationDays })}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">{t('expectedLabel')}</dt>
          <dd>{t('expectedValue', plan.expectedResults.messages)}</dd>
        </div>
      </dl>

      <Table label={t('splitLabel')}>
        <TableHeader>
          <TableRow>
            <TableHead>{t('placement')}</TableHead>
            <TableHead className="text-right">{t('share')}</TableHead>
            <TableHead className="text-right">{t('amount')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {plan.allocations.map((line) => {
            const share =
              plan.totalPoisha > 0 ? Math.round((line.amount / plan.totalPoisha) * 100) : 0;
            return (
              <TableRow key={line.placement}>
                <TableCell>{labels(`placement.${line.placement}`)}</TableCell>
                <TableCell className="text-right tabular-nums">{share}%</TableCell>
                <TableCell className="text-right">
                  <Money amount={line.amount} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">{t('researchTitle')}</h3>
        {sections.map((section) =>
          section.items.length > 0 ? (
            <div key={section.key} className="flex flex-col gap-1">
              <h4 className="text-sm text-muted-foreground">{t(section.key)}</h4>
              <ul className="list-disc pl-5 text-sm">
                {section.items.map((item, index) => (
                  // Deterministic research notes are static lists per immutable plan version.
                  // biome-ignore lint/suspicious/noArrayIndexKey: static list, never reordered.
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
      </div>

      {plan.staffApprovedAt || plan.clientDecidedAt ? (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
          {plan.staffApprovedAt ? (
            <span className="tabular-nums">
              {t('staffApprovedAt', {
                date: format.dateTime(new Date(plan.staffApprovedAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </span>
          ) : null}
          {plan.clientDecidedAt ? (
            <span className="tabular-nums">
              {t('clientDecidedAt', {
                date: format.dateTime(new Date(plan.clientDecidedAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Budget step inside `/admin/campaign`: loads real API budget plan versions and approved brief
 * status, handles deterministic generation, runs staff internal sign-off & send-to-client, and
 * shows read-only client comments and immutable version history.
 */
export function AdminCampaignBudgetStep({
  organisation,
  campaign,
  selectedPlanId,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
  selectedPlanId?: string | null;
}) {
  const t = useTranslations('adminCampaignWorkspace.workspace.budget');
  const format = useFormatter();
  const blockedReasonId = useId();

  const [state, setState] = useState<BudgetLoadState>({ status: 'loading' });
  const [generating, setGenerating] = useState(false);
  const generatingRef = useRef(false);
  const reqRef = useRef(0);

  const loadData = useCallback(
    async (silent = false) => {
      const reqId = ++reqRef.current;
      if (!silent) {
        setState({ status: 'loading' });
      }
      try {
        const [plansRes, latestBrief] = await Promise.all([
          fetchPlanVersions(organisation.id, campaign.id),
          fetchLatestBrief(organisation.id, campaign.id),
        ]);
        if (reqId !== reqRef.current) return;
        setState({ status: 'ready', versions: plansRes.items, latestBrief });
      } catch {
        if (reqId !== reqRef.current) return;
        setState({ status: 'error' });
      }
    },
    [organisation.id, campaign.id],
  );

  useEffect(() => {
    void loadData(false);
    return () => {
      reqRef.current += 1;
    };
  }, [loadData]);

  async function handleGenerate() {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setGenerating(true);
    try {
      const created = await generateCampaignPlan(organisation.id, campaign.id);
      toast.success(t('generated', { version: created.version }));
      await loadData(true);
    } catch (error) {
      if (error instanceof PlansApiError && error.status === 409) {
        toast.error(t('generateConflict'));
        await loadData(true);
      } else {
        toast.error(t('generateError'));
      }
    } finally {
      generatingRef.current = false;
      setGenerating(false);
    }
  }

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadData(false)} />;
  }

  const { versions, latestBrief } = state;
  const latest = latestPlanVersion(versions);

  if (!latest) {
    const canGenerate = latestBrief?.status === 'approved';
    return (
      <EmptyState
        icon={PiggyBank}
        title={t('emptyTitle')}
        description={canGenerate ? t('emptyReadyDescription') : t('emptyBlockedDescription')}
        descriptionId={canGenerate ? undefined : blockedReasonId}
        action={
          canGenerate ? (
            <Button type="button" loading={generating} onClick={() => void handleGenerate()}>
              {generating ? t('generating') : t('generate')}
            </Button>
          ) : (
            <Button type="button" disabled aria-describedby={blockedReasonId}>
              {t('generate')}
            </Button>
          )
        }
      />
    );
  }

  const displayed =
    (selectedPlanId ? versions.find((v) => v.id === selectedPlanId) : null) ?? latest;
  const isLatest = latest.id === displayed.id;
  const answeredComment = isLatest
    ? answeredPlanChangeRequestForVersion(versions, displayed)
    : null;
  const ordered = orderPlanVersionsNewestFirst(versions);

  const latestHref = adminCampaignHref({
    organisationId: organisation.id,
    campaignId: campaign.id,
    step: 'budget',
    planId: latest.id,
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle>
                <h2>{t('planHeading', { version: displayed.version })}</h2>
              </CardTitle>
              <ApprovalStatusBadge status={displayed.status} />
            </div>
            <Link
              href={`/admin/planner?run=${campaign.id}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('openPlanner')}
            </Link>
          </div>
          <CardDescription>{organisation.name}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {!isLatest ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3.5 text-sm">
              <p className="text-muted-foreground">
                {t('olderVersionNotice', { version: displayed.version })}
              </p>
              <Link
                href={latestHref}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                {t('openLatestVersion', { version: latest.version })}
              </Link>
            </div>
          ) : null}

          {displayed.status === 'changes_requested' && displayed.clientComment ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-sm">
              <p className="font-medium text-foreground">
                {t('clientCommentTitle', { version: displayed.version })}
              </p>
              <blockquote className="mt-1 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground">
                {displayed.clientComment}
              </blockquote>
            </div>
          ) : answeredComment ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-sm">
              <p className="font-medium text-foreground">
                {t('answeringFeedbackTitle', { version: displayed.version - 1 })}
              </p>
              <blockquote className="mt-1 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground">
                {answeredComment}
              </blockquote>
            </div>
          ) : null}

          <BudgetPlanDetails plan={displayed} />

          {isLatest && displayed.status === 'staff_review' ? (
            <StaffReviewActions
              internallyApproved={isPlanInternallyApproved(displayed)}
              sendTitle={t('approveTitle')}
              sendDescription={t('approveDescription', {
                client: organisation.name,
                version: displayed.version,
              })}
              sentMessage={t('approvedToast')}
              sendErrorMessage={t('approveError')}
              onInternalApprove={async () => {
                await approvePlan(organisation.id, displayed.id, { internalOnly: true });
                await loadData(true);
              }}
              onSendToClient={async () => {
                await approvePlan(organisation.id, displayed.id);
                await loadData(true);
              }}
            />
          ) : isLatest ? (
            <p className="text-sm text-muted-foreground">
              {displayed.status === 'client_review'
                ? t('waitingClient')
                : displayed.status === 'approved'
                  ? t('approvedByClient')
                  : t('closedByChangeRequest')}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card aria-labelledby="plan-version-history-title">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <History aria-hidden="true" className="size-4 text-muted-foreground" />
            <h2 id="plan-version-history-title">{t('history.title')}</h2>
          </CardTitle>
          <Badge variant="neutral">{t('history.count', { count: versions.length })}</Badge>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-3">
            {ordered.map((item) => {
              const isNewest = latest.id === item.id;
              const isViewing = displayed.id === item.id;
              return (
                <li
                  key={item.id}
                  aria-current={isViewing ? 'page' : undefined}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3.5 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {t('history.versionTitle', { version: item.version })}
                      </span>
                      <ApprovalStatusBadge status={item.status} />
                      {isNewest ? <Badge variant="info">{t('history.latestBadge')}</Badge> : null}
                      {isViewing ? (
                        <Badge variant="neutral">{t('history.viewingBadge')}</Badge>
                      ) : null}
                    </div>
                    {!isViewing ? (
                      <Link
                        href={adminCampaignHref({
                          organisationId: organisation.id,
                          campaignId: campaign.id,
                          step: 'budget',
                          planId: item.id,
                        })}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        {t('history.inspectVersion')}
                      </Link>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      <Money amount={item.totalPoisha} className="font-medium text-foreground" /> ·{' '}
                      {t('durationValue', { days: item.durationDays })}
                    </span>
                    <span className="tabular-nums">
                      {format.dateTime(new Date(item.createdAt), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  {item.clientComment ? (
                    <p className="text-xs text-muted-foreground">{item.clientComment}</p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
