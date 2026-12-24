'use client';

import {
  formatBdt,
  type PublishingQueueMissingReason,
  type PublishingQueueResponse,
  type PublishingQueueStatus,
} from '@alias/contracts';
import { Send } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import { listPublishingQueueApi } from '@/lib/publishing-api';
import { cn } from '@/lib/utils';

const PUBLISHING_PAGE_SIZE = 20;

function statusBadgeVariant(
  status: PublishingQueueStatus,
): 'success' | 'info' | 'warning' | 'neutral' {
  if (status === 'live' || status === 'ready_to_publish') return 'success';
  if (status === 'waiting_for_meta' || status === 'blocked') return 'warning';
  if (status === 'paused') return 'info';
  return 'neutral';
}

function missingReasonLabel(
  t: ReturnType<typeof useTranslations<'adminPublishing'>>,
  reason: PublishingQueueMissingReason,
): string {
  if (reason === 'meta_not_connected') return t('missing.metaNotConnected');
  if (reason === 'creative_set_not_approved') return t('missing.creativesNotApproved');
  return t('missing.planNotApproved');
}

/**
 * Publishing queue (`/admin/publishing`): read-only cross-client overview backed by
 * `GET /api/v1/publishing-queue`, showing both campaigns ready to publish (with any missing
 * prerequisites) and campaigns already live/paused/ended. Every row opens the campaign's Live step.
 */
export function PublishingQueue({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminPublishing');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: PublishingQueueResponse }
  >({ status: 'loading' });
  const reqRef = useRef(0);

  const loadQueue = useCallback(async (targetPage: number) => {
    const reqId = ++reqRef.current;
    setState({ status: 'loading' });
    try {
      const data = await listPublishingQueueApi({ page: targetPage, limit: PUBLISHING_PAGE_SIZE });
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
    return <EmptyState icon={Send} title={t('emptyTitle')} description={t('emptyDescription')} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">{t('realIntro')}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {t('realCount', { count: pagination.total })}
        </p>
      </div>

      <nav aria-label={t('queueLabel')}>
        <ul className="flex flex-col gap-3">
          {items.map((item) => {
            const href = adminCampaignHref({
              organisationId: item.organisation.id,
              campaignId: item.campaign.id,
              step: 'live',
            });
            const isHighlighted = selectedRunId === item.campaign.id;
            const budgetPoisha =
              item.publishedCampaign?.budgetPoisha ?? item.approvedPlan?.totalPoisha ?? null;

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
                    <span className="text-sm text-muted-foreground break-words">
                      {t('realItemLine', {
                        number: item.campaign.number,
                        name: item.campaign.name,
                      })}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {budgetPoisha !== null ? (
                        <span className="tabular-nums">
                          {t('budgetSummary', { budget: formatBdt(budgetPoisha) })}
                        </span>
                      ) : null}
                      {item.missing.length > 0 ? (
                        <span>
                          {t('missingPrefix', {
                            reasons: item.missing
                              .map((reason) => missingReasonLabel(t, reason))
                              .join(', '),
                          })}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Badge variant={statusBadgeVariant(item.queueStatus)}>
                      {t(`queueStatuses.${item.queueStatus}`)}
                    </Badge>
                    <span className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                      {t('openLiveStep')}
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
