'use client';

import { type BudgetPlan, formatBdt, type PlannerQueueResponse } from '@alias/contracts';
import { PiggyBank } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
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
import { adminCampaignHref, isApiUuid } from '@/lib/admin-campaigns-api';
import { isStaffInternallyApproved } from '@/lib/data/approval';
import {
  approvePlan,
  generatePlan,
  internalApprovePlan,
  listPlannerQueue,
  type PlannerItem,
} from '@/lib/data/plans';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { fetchPlannerQueue } from '@/lib/plans-api';
import { cn } from '@/lib/utils';

const SEEDED_FLAG_KEY = 'alias-demo:e2e-seeded';
const PLANNER_PAGE_SIZE = 20;

/**
 * Where a queue item is: no plan yet, a plan for staff to review, or with the client. A queue
 * item's plan is only ever `staff_review` or `client_review` (generated plans start in staff
 * review, and the run leaves the queue once the client approves).
 */
function itemStateKey(plan: BudgetPlan | null) {
  if (!plan) return 'needsPlan' as const;
  return plan.status === 'staff_review' ? ('toReview' as const) : ('withClient' as const);
}

function PlanDetails({ plan }: { plan: BudgetPlan }) {
  const t = useTranslations('adminPlanner');
  const labels = useTranslations('adminLabels');
  const research = plan.researchSummary;
  const lists = [
    { key: 'findings', items: research.points },
    { key: 'competitors', items: research.competitorNotes },
    { key: 'assumptions', items: research.assumptions },
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-medium">{t('planTitle', { version: plan.version })}</h3>
        <ApprovalStatusBadge status={plan.status} />
      </div>
      <p className="text-sm tabular-nums">
        {t('totalLine', { amount: formatBdt(plan.total), days: plan.durationDays })}
      </p>
      <Table label={t('splitLabel')}>
        <TableHeader>
          <TableRow>
            <TableHead>{t('placement')}</TableHead>
            <TableHead className="text-right">{t('amount')}</TableHead>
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
      <p className="text-sm">{t('expectedLine', plan.expectedResults.messages)}</p>
      <div className="flex flex-col gap-3">
        <h4 className="font-medium">{t('research')}</h4>
        {lists.map((list) =>
          list.items.length > 0 ? (
            <div key={list.key} className="flex flex-col gap-1">
              <h5 className="text-sm text-muted-foreground">{t(list.key)}</h5>
              <ul className="list-disc pl-5 text-sm">
                {list.items.map((item, index) => (
                  // Findings are plain strings that may repeat; their order is their identity.
                  // biome-ignore lint/suspicious/noArrayIndexKey: a static list, never reordered.
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

/**
 * The AG-4 budget planner (`/admin/planner`):
 * - Uses the real `GET /api/v1/planner-queue` endpoint for signed-in staff (`RealBudgetPlanner`),
 *   linking each queued campaign directly into its `/admin/campaign?step=budget` workspace.
 * - Preserves `LegacyDemoBudgetPlanner` for legacy demo slugs (`?run=run-...`) or seeded demo
 *   browser sessions (`e2e-seeded`), keeping existing demo behaviour unchanged until issue 152.
 */
export function BudgetPlanner({ selectedRunId }: { selectedRunId: string | null }) {
  const [mode, setMode] = useState<'pending' | 'real' | 'demo'>('pending');

  useEffect(() => {
    if (selectedRunId !== null && !isApiUuid(selectedRunId)) {
      setMode('demo');
      return;
    }
    const isSeededDemo =
      selectedRunId === null &&
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(SEEDED_FLAG_KEY) === 'yes';
    setMode(isSeededDemo ? 'demo' : 'real');
  }, [selectedRunId]);

  if (mode === 'pending') return <LoadingState />;
  if (mode === 'demo') return <LegacyDemoBudgetPlanner selectedRunId={selectedRunId} />;
  return <RealBudgetPlanner selectedCampaignId={selectedRunId} />;
}

function realStateLabel(
  t: ReturnType<typeof useTranslations<'adminPlanner'>>,
  plan: PlannerQueueResponse['items'][number]['plan'],
): string {
  if (!plan) return t('realState.needsPlan');
  if (plan.status === 'staff_review') return t('realState.staffReview', { version: plan.version });
  if (plan.status === 'client_review')
    return t('realState.clientReview', { version: plan.version });
  if (plan.status === 'changes_requested') {
    return t('realState.changesRequested', { version: plan.version });
  }
  return t('realState.approved', { version: plan.version });
}

function RealBudgetPlanner({ selectedCampaignId }: { selectedCampaignId: string | null }) {
  const t = useTranslations('adminPlanner');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: PlannerQueueResponse }
  >({ status: 'loading' });
  const reqRef = useRef(0);

  const loadQueue = useCallback(async (targetPage: number) => {
    const reqId = ++reqRef.current;
    setState({ status: 'loading' });
    try {
      const data = await fetchPlannerQueue({ page: targetPage, limit: PLANNER_PAGE_SIZE });
      if (reqId !== reqRef.current) return;
      setState({ status: 'ready', data });
    } catch {
      if (reqId !== reqRef.current) return;
      setState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    void loadQueue(page);
    return () => {
      reqRef.current += 1;
    };
  }, [loadQueue, page]);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadQueue(page)} />;
  }

  const { items, pagination } = state.data;
  if (items.length === 0) {
    return (
      <EmptyState
        icon={PiggyBank}
        title={t('realEmptyTitle')}
        description={t('realEmptyDescription')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">{t('realIntro')}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {t('realCount', { count: pagination.total })}
        </p>
      </div>

      <nav aria-label={t('realQueueLabel')}>
        <ul className="flex flex-col gap-3">
          {items.map((item) => {
            const href = adminCampaignHref({
              organisationId: item.organisation.id,
              campaignId: item.campaign.id,
              step: 'budget',
            });
            const isHighlighted = selectedCampaignId === item.campaign.id;
            return (
              <li key={item.campaign.id}>
                <Link
                  href={href}
                  aria-current={isHighlighted ? 'true' : undefined}
                  className={cn(
                    'flex flex-col gap-2 rounded-lg border bg-card p-4 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between',
                    isHighlighted && 'border-primary',
                  )}
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate font-semibold text-foreground">
                      {item.organisation.name}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {t('realItemLine', {
                        number: item.campaign.number,
                        name: item.campaign.name,
                        state: realStateLabel(t, item.plan),
                      })}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t('briefSummary', {
                        version: item.brief.version,
                        days: item.brief.durationDays,
                        budget: formatBdt(item.brief.budget),
                      })}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {item.plan ? <ApprovalStatusBadge status={item.plan.status} /> : null}
                    <span className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                      {t('openBudgetStep')}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {pagination.totalPages > 1 ? (
        <nav aria-label={t('paginationLabel')} className="flex items-center justify-between gap-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {t('previousPage')}
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {t('paginationStatus', { page: pagination.page, totalPages: pagination.totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
          >
            {t('nextPage')}
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function LegacyDemoBudgetPlanner({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminPlanner');
  const queue = useDemoQuery(listPlannerQueue, []);
  const [generatingRunId, setGeneratingRunId] = useState<string | null>(null);

  if (queue.status === 'loading') return <LoadingState />;
  if (queue.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={queue.retry} />;
  if (queue.data.length === 0) {
    return (
      <EmptyState icon={PiggyBank} title={t('emptyTitle')} description={t('emptyDescription')} />
    );
  }

  const items = queue.data;
  const selected: PlannerItem | undefined =
    items.find((item) => item.run.id === selectedRunId) ?? items[0];
  if (!selected) return null;
  const isGenerating = generatingRunId === selected.run.id;

  async function generate(runId: string) {
    setGeneratingRunId(runId);
    try {
      await generatePlan({ runId });
      toast.success(t('generated', { version: 1 }));
    } catch {
      toast.error(t('generateError'));
    } finally {
      setGeneratingRunId(null);
    }
  }

  let body: ReactNode;
  if (!selected.plan) {
    body = (
      <div className="flex flex-col items-start gap-4">
        <p className="text-sm text-muted-foreground">{t('generateDescription')}</p>
        <Button loading={isGenerating} onClick={() => generate(selected.run.id)}>
          {isGenerating ? t('generating') : t('generate')}
        </Button>
        {isGenerating ? <LoadingState label={t('generating')} /> : null}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-6">
        <PlanDetails plan={selected.plan} />
        {selected.plan.status === 'staff_review' ? (
          <StaffReviewActions
            internallyApproved={isStaffInternallyApproved(selected.plan)}
            sendTitle={t('approveTitle')}
            sendDescription={t('approveDescription', {
              client: selected.organisation.name,
              version: selected.plan.version,
            })}
            sentMessage={t('approved')}
            sendErrorMessage={t('approveError')}
            onInternalApprove={() => internalApprovePlan({ runId: selected.run.id })}
            onSendToClient={() => approvePlan({ runId: selected.run.id, side: 'staff' })}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t('waitingClient')}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground">{t('intro')}</p>
      <div className="grid gap-6 lg:grid-cols-3">
        <nav aria-label={t('queueLabel')} className="lg:col-span-1">
          <ul className="flex flex-col gap-2">
            {items.map((item) => {
              const isSelected = item.run.id === selected.run.id;
              return (
                <li key={item.run.id}>
                  <Link
                    href={`/admin/planner?run=${item.run.id}`}
                    scroll={false}
                    aria-current={isSelected ? 'true' : undefined}
                    className={cn(
                      'flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-muted',
                      isSelected && 'border-primary bg-muted font-medium',
                    )}
                  >
                    <span>{item.organisation.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('itemLine', {
                        number: item.run.number,
                        state: t(`item.${itemStateKey(item.plan)}`),
                      })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              <h2>{selected.organisation.name}</h2>
            </CardTitle>
            <CardDescription>
              {t('briefSummary', {
                version: selected.brief.version,
                days: selected.brief.durationDays,
                budget: formatBdt(selected.brief.budget),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <Link
              href={`/admin/briefs/${selected.brief.id}`}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
            >
              {t('openBrief')}
            </Link>
            {body}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
