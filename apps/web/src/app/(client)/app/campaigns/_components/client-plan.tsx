'use client';

import type { BudgetPlan } from '@alias/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { DetailField } from '@/app/_components/detail-field';
import { readCurrentRun } from '@/app/(client)/app/_components/current-run';
import { RequestOutputChangesDialog } from '@/app/(client)/app/_components/request-output-changes-dialog';
import { NoRunState, WaitingState } from '@/app/(client)/app/_components/run-states';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { approvePlan, getPlanVersions, requestPlanChanges } from '@/lib/data/plans';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** The current run and its visible plan versions (Q1: staff-approved only). */
async function readClientPlan() {
  const current = await readCurrentRun();
  if (!current) return null;
  if (!current.run) return { runId: null, versions: [] as BudgetPlan[] };
  return { runId: current.run.id, versions: await getPlanVersions(current.run.id) };
}

/**
 * The client's budget plan (`/app/plan`): the waiting state (Q1) until staff approve it, then
 * the total, duration, split with percentage bars, expected results and research summary, with
 * **Approve** and **Request changes**.
 */
export function ClientPlan() {
  const t = useTranslations('clientPlan');
  const router = useRouter();
  const screen = useDemoQuery(readClientPlan, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { runId, versions } = screen.data;
  if (!runId) return <NoRunState description={t('noRun')} />;

  const latest = versions.at(-1);
  const waiting = !latest || latest.status === 'changes_requested';
  const plan = waiting ? null : latest;

  if (!plan) return <WaitingState description={t('waiting')} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <ApprovalStatusBadge status={plan.status} />
        <p className="text-sm text-muted-foreground">
          {t('versionLine', { version: plan.version })}
        </p>
      </div>
      <PlanDetails plan={plan} />
      <div
        className={
          plan.status === 'client_review'
            ? 'sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-4 shadow-sm backdrop-blur'
            : 'flex flex-wrap items-center gap-3'
        }
      >
        {plan.status === 'client_review' ? (
          <>
            <ApproveDialog
              label={t('approve')}
              title={t('approveTitle')}
              description={t('approveDescription')}
              confirmLabel={t('approveConfirm')}
              doneMessage={t('approved')}
              errorMessage={t('approveError')}
              onApprove={async () => {
                await approvePlan({ runId, side: 'client' });
                router.push('/app');
              }}
            />
            <RequestOutputChangesDialog
              openLabel={t('requestChanges.open')}
              title={t('requestChanges.title')}
              description={t('requestChanges.description')}
              fieldLabel={t('requestChanges.label')}
              placeholder={t('requestChanges.placeholder')}
              requiredMessage={t('requestChanges.required')}
              cancelLabel={t('requestChanges.cancel')}
              sendLabel={t('requestChanges.send')}
              sentMessage={t('requestChanges.sent')}
              errorMessage={t('requestChanges.error')}
              onSubmit={async (comment) => {
                await requestPlanChanges({ runId, comment });
              }}
            />
          </>
        ) : (
          <Link href="/app" className={buttonVariants()}>
            {t('nextStep')}
          </Link>
        )}
      </div>
    </div>
  );
}

export type PlanDetailsViewModel = Pick<
  BudgetPlan,
  'total' | 'durationDays' | 'allocations' | 'expectedResults' | 'researchSummary'
>;

export function PlanDetails({ plan }: { plan: PlanDetailsViewModel }) {
  const t = useTranslations('clientPlan');
  const research = plan.researchSummary;
  const lists = [
    { key: 'findings', items: research.points },
    { key: 'competitors', items: research.competitorNotes },
    { key: 'assumptions', items: research.assumptions },
  ] as const;

  return (
    <>
      <Card>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3">
            <DetailField label={t('total')}>
              <Money amount={plan.total} className="text-lg font-semibold" />
            </DetailField>
            <DetailField label={t('duration')}>
              {t('durationValue', { days: plan.durationDays })}
            </DetailField>
            <DetailField label={t('expected')}>
              {t('expectedValue', plan.expectedResults.messages)}
            </DetailField>
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby="plan-split" className="flex flex-col gap-3">
        <h2 id="plan-split" className="text-lg font-semibold">
          {t('split')}
        </h2>
        <Table label={t('splitTable')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('placement')}</TableHead>
              <TableHead>{t('share')}</TableHead>
              <TableHead className="text-right">{t('amount')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plan.allocations.map((line) => {
              const percent = plan.total > 0 ? Math.round((line.amount / plan.total) * 100) : 0;
              return (
                <TableRow key={line.placement}>
                  <TableCell>{t(`placements.${line.placement}`)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">{percent}%</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Money amount={line.amount} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t('research')}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {lists.map((list) =>
            list.items.length > 0 ? (
              <div key={list.key} className="flex flex-col gap-1">
                <h3 className="text-sm text-muted-foreground">{t(list.key)}</h3>
                <ul className="list-disc pl-5">
                  {list.items.map((item, index) => (
                    // Findings are plain strings that may repeat; their order is their identity.
                    // biome-ignore lint/suspicious/noArrayIndexKey: a static list, never reordered.
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </CardContent>
      </Card>
    </>
  );
}
