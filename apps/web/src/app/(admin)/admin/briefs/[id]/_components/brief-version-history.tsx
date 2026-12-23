'use client';

import type { BriefDto } from '@alias/contracts';
import { History } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { latestBriefVersion, orderBriefVersionsNewestFirst } from '@/lib/briefs-api';

type BriefVersionHistoryProps = {
  organisationId: string;
  versions: readonly BriefDto[];
  selectedBriefId?: string;
};

/**
 * Campaign brief version history (newest first), distinguishing the latest version from
 * immutable historical versions and linking each version for read-only inspection.
 */
export function BriefVersionHistory({
  organisationId,
  versions,
  selectedBriefId,
}: BriefVersionHistoryProps) {
  const t = useTranslations('adminBrief');
  const format = useFormatter();

  const ordered = orderBriefVersionsNewestFirst(versions);
  const latest = latestBriefVersion(versions);

  return (
    <Card aria-labelledby="brief-version-history-title">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <History aria-hidden="true" className="size-4 text-muted-foreground" />
          <h2 id="brief-version-history-title">{t('history.title')}</h2>
        </CardTitle>
        <Badge variant="neutral">{t('history.count', { count: versions.length })}</Badge>
      </CardHeader>
      <CardContent>
        {ordered.length === 0 ? (
          <EmptyState
            icon={History}
            title={t('history.emptyTitle')}
            description={t('history.emptyDescription')}
          />
        ) : (
          <ol className="flex flex-col gap-3">
            {ordered.map((item) => {
              const isLatest = latest?.id === item.id;
              const isSelected = selectedBriefId === item.id;
              return (
                <li
                  key={item.id}
                  aria-current={isSelected ? 'page' : undefined}
                  className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-3.5 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {t('history.versionTitle', { version: item.version })}
                      </span>
                      <ApprovalStatusBadge status={item.status} />
                      {isLatest ? <Badge variant="info">{t('history.latestBadge')}</Badge> : null}
                      {isSelected ? (
                        <Badge variant="neutral">{t('history.viewingBadge')}</Badge>
                      ) : null}
                    </div>
                    {!isSelected ? (
                      <Link
                        href={`/admin/briefs/${item.id}?organisation=${organisationId}`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        {t('history.inspectVersion')}
                      </Link>
                    ) : null}
                  </div>

                  <p className="text-sm text-foreground">{item.offer}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      <Money amount={item.budget} className="font-medium text-foreground" /> ·{' '}
                      {t('fields.durationValue', { days: item.durationDays })}
                    </span>
                    <span className="tabular-nums">
                      {t('history.createdAt', {
                        date: format.dateTime(new Date(item.createdAt), {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }),
                      })}
                    </span>
                    {item.staffApprovedAt ? (
                      <span className="tabular-nums">
                        {t('metadata.staffApproved', {
                          date: format.dateTime(new Date(item.staffApprovedAt), {
                            dateStyle: 'medium',
                          }),
                        })}
                      </span>
                    ) : null}
                    {item.clientDecidedAt ? (
                      <span className="tabular-nums">
                        {t('metadata.clientDecided', {
                          date: format.dateTime(new Date(item.clientDecidedAt), {
                            dateStyle: 'medium',
                          }),
                        })}
                      </span>
                    ) : null}
                  </div>

                  {item.clientComment ? (
                    <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs">
                      <p className="font-medium text-muted-foreground">
                        {t('history.clientCommentLabel')}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                        {item.clientComment}
                      </p>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
