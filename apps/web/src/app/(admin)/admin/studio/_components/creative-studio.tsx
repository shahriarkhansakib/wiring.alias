'use client';

import type { CreativeQueueResponse } from '@alias/contracts';
import { Images } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import { fetchCreativeQueue } from '@/lib/creatives-api';
import { cn } from '@/lib/utils';

const STUDIO_PAGE_SIZE = 20;

function creativeStateLabel(
  t: ReturnType<typeof useTranslations<'adminStudio'>>,
  creativeSet: CreativeQueueResponse['items'][number]['creativeSet'],
): string {
  if (!creativeSet) return t('realState.needsCreatives');
  if (creativeSet.status === 'staff_review') {
    return t('realState.staffReview', { version: creativeSet.version });
  }
  if (creativeSet.status === 'client_review') {
    return t('realState.clientReview', { version: creativeSet.version });
  }
  if (creativeSet.status === 'changes_requested') {
    return t('realState.changesRequested', { version: creativeSet.version });
  }
  return t('realState.approved', { version: creativeSet.version });
}

/**
 * Creative Studio (`/admin/studio`): read-only cross-client overview backed by
 * `GET /api/v1/creative-queue`. Each row identifies both client organisation and campaign name
 * and opens the campaign's Creatives step (`/admin/campaign?client=...&campaign=...&step=creatives`).
 */
export function CreativeStudio({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminStudio');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: CreativeQueueResponse }
  >({ status: 'loading' });
  const reqRef = useRef(0);

  const loadQueue = useCallback(async (targetPage: number) => {
    const reqId = ++reqRef.current;
    setState({ status: 'loading' });
    try {
      const data = await fetchCreativeQueue({ page: targetPage, limit: STUDIO_PAGE_SIZE });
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
        icon={Images}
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
              step: 'creatives',
            });
            const isHighlighted = selectedRunId === item.campaign.id;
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
                        state: creativeStateLabel(t, item.creativeSet),
                      })}
                    </span>
                    {item.creativeSet ? (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {t('creativesCountSummary', { count: item.creativeSet.creativeCount })}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {item.creativeSet ? (
                      <ApprovalStatusBadge status={item.creativeSet.status} />
                    ) : (
                      <Badge variant="neutral">{t('realState.needsCreatives')}</Badge>
                    )}
                    <span className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                      {t('openCreativesStep')}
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
