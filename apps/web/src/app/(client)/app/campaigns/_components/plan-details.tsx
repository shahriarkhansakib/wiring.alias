'use client';

import type { BudgetPlanDto } from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { DetailField } from '@/app/_components/detail-field';
import { Money } from '@/components/money';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export type PlanDetailsViewModel = Pick<
  BudgetPlanDto,
  'durationDays' | 'allocations' | 'expectedResults' | 'researchSummary'
> & {
  /** The whole budget, in poisha. */
  total: number;
};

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
