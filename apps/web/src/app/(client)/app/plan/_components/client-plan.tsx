'use client';

import type { BudgetPlan } from '@alias/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { readCurrentRun } from '@/app/(client)/app/_components/current-run';
import { DetailField } from '@/app/(client)/app/_components/detail-field';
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
import { approvePlan, getPlan } from '@/lib/data/plans';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** The current run and its plan as the client may see it (Q1: `null` until staff approve it). */
async function readClientPlan() {
  const current = await readCurrentRun();
  if (!current) return null;
  if (!current.run) return { runId: null, plan: null };
  return { runId: current.run.id, plan: await getPlan(current.run.id) };
}

/**
 * The client's budget plan (`/app/plan`): the waiting state (Q1) until staff approve it, then
 * the total, duration, split, expected results and research summary, with **Approve** (then
 * Home). Approve-only in the skeleton (D6). Once approved, read-only with a link to the next step.
 */
export function ClientPlan() {
  const t = useTranslations('clientPlan');
  const router = useRouter();
  const screen = useDemoQuery(readClientPlan, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { runId, plan } = screen.data;
  if (!runId) return <NoRunState description={t('noRun')} />;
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
      <div className="flex flex-wrap items-center gap-3">
        {plan.status === 'client_review' ? (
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
        ) : (
          <Link href="/app" className={buttonVariants()}>
            {t('nextStep')}
          </Link>
        )}
      </div>
    </div>
  );
}

function PlanDetails({ plan }: { plan: BudgetPlan }) {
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
              <TableHead className="text-right">{t('amount')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plan.allocations.map((line) => (
              <TableRow key={line.placement}>
                <TableCell>{t(`placements.${line.placement}`)}</TableCell>
                <TableCell className="text-right">
                  <Money amount={line.amount} />
                </TableCell>
              </TableRow>
            ))}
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
