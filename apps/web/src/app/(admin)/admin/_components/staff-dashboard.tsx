'use client';

import type {
  BriefQueueResponse,
  CreativeQueueResponse,
  InboxConversationSummaryDto,
  PlannerQueueResponse,
  PublishingQueueResponse,
} from '@alias/contracts';
import { FileText, Images, MessageSquare, PiggyBank, Send } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import { deriveAdminInboxDisplayState, fetchInboxConversations } from '@/lib/admin-inbox-api';
import { fetchBriefQueue } from '@/lib/briefs-api';
import { fetchCreativeQueue } from '@/lib/creatives-api';
import { fetchOrganisations } from '@/lib/organisations-api';
import { fetchPlannerQueue } from '@/lib/plans-api';
import { listPublishingQueueApi } from '@/lib/publishing-api';

const DASHBOARD_LIST_LIMIT = 5;

type SectionState<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

function useSectionLoader<T>(loader: () => Promise<T>): {
  state: SectionState<T>;
  retry: () => void;
} {
  const [state, setState] = useState<SectionState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` triggers manual retry.
  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    loader()
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [loader, attempt]);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}

function DashboardSectionCard({
  title,
  count,
  viewAllHref,
  viewAllLabel,
  icon: Icon,
  state,
  errorMessage,
  emptyMessage,
  onRetry,
  children,
}: {
  title: string;
  count: number | null;
  viewAllHref: string;
  viewAllLabel: string;
  icon: typeof MessageSquare;
  state: SectionState<unknown>;
  errorMessage: string;
  emptyMessage: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('adminDashboard');
  return (
    <Card role="region" aria-label={title} className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <CardTitle className="truncate text-base">
            <h2>{title}</h2>
          </CardTitle>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {state.status === 'ready' && count !== null ? (
            <Badge variant={count > 0 ? 'info' : 'neutral'}>
              {count > 0 ? t('waitingCount', { count }) : t('nothingWaiting')}
            </Badge>
          ) : null}
          <Link
            href={viewAllHref}
            className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {viewAllLabel}
          </Link>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2">
        {state.status === 'loading' ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : state.status === 'error' ? (
          <ErrorState message={errorMessage} onRetry={onRetry} />
        ) : count === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Staff Dashboard (`/admin`): five independent cross-client work queues fetched once per section
 * in parallel. A failure in one section renders an inline error with Retry without blanking the
 * rest of the dashboard.
 */
export function StaffDashboard() {
  const t = useTranslations('adminDashboard');
  const pubT = useTranslations('adminPublishing');

  const loadChats = useCallback(async (): Promise<{
    waiting: (InboxConversationSummaryDto & { organisationName: string })[];
    totalWaiting: number;
  }> => {
    const [all, organisations] = await Promise.all([
      fetchInboxConversations(),
      fetchOrganisations(),
    ]);
    const orgNames = new Map(organisations.map((org) => [org.id, org.name]));
    const waiting = all
      .filter((item) => deriveAdminInboxDisplayState(item.conversation) === 'waiting_for_staff')
      .map((item) => ({
        ...item,
        organisationName:
          orgNames.get(item.conversation.organisationId) ?? item.conversation.channel,
      }));
    return { waiting: waiting.slice(0, DASHBOARD_LIST_LIMIT), totalWaiting: waiting.length };
  }, []);

  const loadBriefs = useCallback(
    (): Promise<BriefQueueResponse> => fetchBriefQueue({ page: 1, limit: DASHBOARD_LIST_LIMIT }),
    [],
  );

  const loadPlans = useCallback(
    (): Promise<PlannerQueueResponse> =>
      fetchPlannerQueue({ page: 1, limit: DASHBOARD_LIST_LIMIT }),
    [],
  );

  const loadCreatives = useCallback(
    (): Promise<CreativeQueueResponse> =>
      fetchCreativeQueue({ page: 1, limit: DASHBOARD_LIST_LIMIT }),
    [],
  );

  const loadPublishing = useCallback(
    (): Promise<PublishingQueueResponse> =>
      listPublishingQueueApi({ page: 1, limit: DASHBOARD_LIST_LIMIT }),
    [],
  );

  const chats = useSectionLoader(loadChats);
  const briefs = useSectionLoader(loadBriefs);
  const plans = useSectionLoader(loadPlans);
  const creatives = useSectionLoader(loadCreatives);
  const publishing = useSectionLoader(loadPublishing);

  const summaryItems = [
    {
      key: 'chatsWaiting',
      icon: MessageSquare,
      count: chats.state.status === 'ready' ? chats.state.data.totalWaiting : null,
      loading: chats.state.status === 'loading',
      error: chats.state.status === 'error',
    },
    {
      key: 'briefsToReview',
      icon: FileText,
      count: briefs.state.status === 'ready' ? briefs.state.data.pagination.total : null,
      loading: briefs.state.status === 'loading',
      error: briefs.state.status === 'error',
    },
    {
      key: 'plansToWork',
      icon: PiggyBank,
      count: plans.state.status === 'ready' ? plans.state.data.pagination.total : null,
      loading: plans.state.status === 'loading',
      error: plans.state.status === 'error',
    },
    {
      key: 'creativesToWork',
      icon: Images,
      count: creatives.state.status === 'ready' ? creatives.state.data.pagination.total : null,
      loading: creatives.state.status === 'loading',
      error: creatives.state.status === 'error',
    },
    {
      key: 'readyToPublish',
      icon: Send,
      count: publishing.state.status === 'ready' ? publishing.state.data.pagination.total : null,
      loading: publishing.state.status === 'loading',
      error: publishing.state.status === 'error',
    },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted-foreground">{t('intro')}</p>
        <Link href="/admin/inbox" className={buttonVariants()}>
          {t('openInbox')}
        </Link>
      </div>

      {/* Top count summary tiles */}
      <section aria-labelledby="dashboard-counts-title">
        <h2 id="dashboard-counts-title" className="sr-only">
          {t('statsLabel')}
        </h2>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {summaryItems.map(({ key, icon: Icon, count, loading, error }) => (
            <li key={key}>
              <Card size="sm" className="h-full px-3">
                <dl className="flex flex-col gap-1">
                  <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{t(`cards.${key}.title`)}</span>
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  </dt>
                  <dd className="text-2xl font-semibold tracking-tight tabular-nums">
                    {loading ? <Skeleton className="h-7 w-10" /> : error ? '—' : (count ?? 0)}
                  </dd>
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {/* Independent work queue sections */}
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardSectionCard
          title={t('cards.chatsWaiting.title')}
          count={chats.state.status === 'ready' ? chats.state.data.totalWaiting : null}
          viewAllHref="/admin/inbox"
          viewAllLabel={t('cards.chatsWaiting.link')}
          icon={MessageSquare}
          state={chats.state}
          errorMessage={t('sectionError')}
          emptyMessage={t('sectionEmpty.chats')}
          onRetry={chats.retry}
        >
          {chats.state.status === 'ready' ? (
            <ul className="flex flex-col gap-2">
              {chats.state.data.waiting.map((item) => (
                <li key={item.conversation.id}>
                  <Link
                    href={`/admin/inbox?conversation=${item.conversation.id}`}
                    className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {item.organisationName}
                      </p>
                      {item.latestMessage ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {item.latestMessage.text}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant="info">{item.conversation.channel}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </DashboardSectionCard>

        <DashboardSectionCard
          title={t('cards.briefsToReview.title')}
          count={briefs.state.status === 'ready' ? briefs.state.data.pagination.total : null}
          viewAllHref="/admin/clients"
          viewAllLabel={t('cards.briefsToReview.linkNone')}
          icon={FileText}
          state={briefs.state}
          errorMessage={t('sectionError')}
          emptyMessage={t('sectionEmpty.briefs')}
          onRetry={briefs.retry}
        >
          {briefs.state.status === 'ready' ? (
            <ul className="flex flex-col gap-2">
              {briefs.state.data.items.map((item) => (
                <li key={item.campaign.id}>
                  <Link
                    href={adminCampaignHref({
                      organisationId: item.organisation.id,
                      campaignId: item.campaign.id,
                      step: 'brief',
                    })}
                    className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {item.organisation.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t('campaignRow', {
                          number: item.campaign.number,
                          name: item.campaign.name,
                        })}
                      </p>
                    </div>
                    <ApprovalStatusBadge status={item.brief.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </DashboardSectionCard>

        <DashboardSectionCard
          title={t('cards.plansToWork.title')}
          count={plans.state.status === 'ready' ? plans.state.data.pagination.total : null}
          viewAllHref="/admin/planner"
          viewAllLabel={t('cards.plansToWork.link')}
          icon={PiggyBank}
          state={plans.state}
          errorMessage={t('sectionError')}
          emptyMessage={t('sectionEmpty.plans')}
          onRetry={plans.retry}
        >
          {plans.state.status === 'ready' ? (
            <ul className="flex flex-col gap-2">
              {plans.state.data.items.map((item) => (
                <li key={item.campaign.id}>
                  <Link
                    href={adminCampaignHref({
                      organisationId: item.organisation.id,
                      campaignId: item.campaign.id,
                      step: 'budget',
                    })}
                    className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {item.organisation.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t('campaignRow', {
                          number: item.campaign.number,
                          name: item.campaign.name,
                        })}
                      </p>
                    </div>
                    {item.plan ? (
                      <ApprovalStatusBadge status={item.plan.status} />
                    ) : (
                      <Badge variant="neutral">{t('needsPlan')}</Badge>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </DashboardSectionCard>

        <DashboardSectionCard
          title={t('cards.creativesToWork.title')}
          count={creatives.state.status === 'ready' ? creatives.state.data.pagination.total : null}
          viewAllHref="/admin/studio"
          viewAllLabel={t('cards.creativesToWork.link')}
          icon={Images}
          state={creatives.state}
          errorMessage={t('sectionError')}
          emptyMessage={t('sectionEmpty.creatives')}
          onRetry={creatives.retry}
        >
          {creatives.state.status === 'ready' ? (
            <ul className="flex flex-col gap-2">
              {creatives.state.data.items.map((item) => (
                <li key={item.campaign.id}>
                  <Link
                    href={adminCampaignHref({
                      organisationId: item.organisation.id,
                      campaignId: item.campaign.id,
                      step: 'creatives',
                    })}
                    className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {item.organisation.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t('campaignRow', {
                          number: item.campaign.number,
                          name: item.campaign.name,
                        })}
                      </p>
                    </div>
                    {item.creativeSet ? (
                      <ApprovalStatusBadge status={item.creativeSet.status} />
                    ) : (
                      <Badge variant="neutral">{t('needsCreatives')}</Badge>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </DashboardSectionCard>

        <DashboardSectionCard
          title={t('cards.readyToPublish.title')}
          count={
            publishing.state.status === 'ready' ? publishing.state.data.pagination.total : null
          }
          viewAllHref="/admin/publishing"
          viewAllLabel={t('cards.readyToPublish.link')}
          icon={Send}
          state={publishing.state}
          errorMessage={t('sectionError')}
          emptyMessage={t('sectionEmpty.publishing')}
          onRetry={publishing.retry}
        >
          {publishing.state.status === 'ready' ? (
            <ul className="flex flex-col gap-2">
              {publishing.state.data.items.map((item) => (
                <li key={item.campaign.id}>
                  <Link
                    href={adminCampaignHref({
                      organisationId: item.organisation.id,
                      campaignId: item.campaign.id,
                      step: 'live',
                    })}
                    className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {item.organisation.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t('campaignRow', {
                          number: item.campaign.number,
                          name: item.campaign.name,
                        })}
                      </p>
                    </div>
                    <Badge
                      variant={
                        item.queueStatus === 'live' || item.queueStatus === 'ready_to_publish'
                          ? 'success'
                          : 'neutral'
                      }
                    >
                      {pubT(`queueStatuses.${item.queueStatus}`)}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </DashboardSectionCard>
      </div>
    </div>
  );
}
