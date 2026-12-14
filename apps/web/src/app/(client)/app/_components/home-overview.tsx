'use client';

import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  FileText,
  Hourglass,
  Images,
  Layers,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  PiggyBank,
  PlugZap,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getHomeOverview,
  listWorkspaceSummaries,
  type NextAction,
  type ProgressStep,
} from '@/lib/data/progress';
import { getSession, selectOrganisation } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

/** Home's overview and visible workspaces for the signed-in client. */
async function readHome() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  const [overview, workspaces] = await Promise.all([
    getHomeOverview(selectedOrganisationId),
    listWorkspaceSummaries(),
  ]);
  return { overview, workspaces, selectedOrganisationId };
}

/** Label keys for each progress step. */
const STEP_LABEL = {
  chat: 'chat',
  brief: 'brief',
  plan: 'plan',
  creatives: 'creatives',
  connect_meta: 'connectMeta',
  live: 'live',
  results: 'results',
} as const satisfies Record<ProgressStep, string>;

/** The actions whose card has a primary link (each has a `link` text in `en.json`). */
type ActionWithLink =
  | 'chat'
  | 'reviewBrief'
  | 'reviewPlan'
  | 'reviewCreatives'
  | 'connectMeta'
  | 'live'
  | 'results';

/** How a next action is shown: its text key, and its one primary link, if any. */
type NextActionView = {
  key:
    | ActionWithLink
    | 'noConversation'
    | `preparing${'Brief' | 'Plan' | 'Creatives'}`
    | 'publishing';
  link: { key: ActionWithLink; href: string } | null;
  /** A secondary link to the chat while the brief is being prepared. */
  chatLink: boolean;
};

const PREPARING_KEY = {
  brief: 'preparingBrief',
  plan: 'preparingPlan',
  creatives: 'preparingCreatives',
} as const;
const REVIEW_KEY = {
  brief: 'reviewBrief',
  plan: 'reviewPlan',
  creatives: 'reviewCreatives',
} as const;

/** A card with a primary link. */
function withLink(key: ActionWithLink, href: string): NextActionView {
  return { key, link: { key, href }, chatLink: false };
}

/** The icon in the Next step card, by what the client is asked to do (decorative). */
const ACTION_ICON: Record<NextActionView['key'], LucideIcon> = {
  chat: MessagesSquare,
  noConversation: MessagesSquare,
  preparingBrief: Hourglass,
  preparingPlan: Hourglass,
  preparingCreatives: Hourglass,
  publishing: Hourglass,
  reviewBrief: FileText,
  reviewPlan: PiggyBank,
  reviewCreatives: Images,
  connectMeta: PlugZap,
  live: Megaphone,
  results: TrendingUp,
};

function viewOf(action: NextAction, organisationId: string): NextActionView {
  switch (action.kind) {
    case 'chat':
      return withLink('chat', '/app/chat');
    case 'no_conversation':
      return { key: 'noConversation', link: null, chatLink: false };
    case 'preparing':
      return { key: PREPARING_KEY[action.output], link: null, chatLink: action.output === 'brief' };
    case 'review':
      return withLink(
        REVIEW_KEY[action.output],
        `/app/campaigns?org=${organisationId}&step=${action.output}`,
      );
    case 'connect_meta':
      return withLink('connectMeta', '/app/settings');
    case 'publishing':
      return { key: 'publishing', link: null, chatLink: false };
    case 'live':
      return withLink('live', `/app/campaigns/${action.campaignId}`);
    case 'results':
      return withLink('results', `/app/campaigns/${action.campaignId}`);
  }
}

function stageBadgeVariant(step: ProgressStep, hasRun: boolean): 'success' | 'primary' | 'neutral' {
  if (!hasRun) return 'neutral';
  if (step === 'live' || step === 'results') return 'success';
  return 'primary';
}

/**
 * Home (`/app`): clean SaaS client overview with the **Next step** action hero,
 * compact key-metric summary strip, quick campaign directory, and recent activity timeline.
 */
export function HomeOverview() {
  const t = useTranslations('clientHome');
  const format = useFormatter();
  const router = useRouter();
  const home = useDemoQuery(readHome, []);

  if (home.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={home.retry} />;
  }
  if (home.status === 'loading' || home.data === null) return <LoadingState />;

  const { overview, workspaces, selectedOrganisationId } = home.data;
  const { progress, snapshot, activity } = overview;
  const { step, nextAction } = progress;
  const view = viewOf(nextAction, selectedOrganisationId);
  const ActionIcon = ACTION_ICON[view.key];
  const activeWorkspace = workspaces.find((ws) => ws.organisation.id === selectedOrganisationId);
  const needsClientAction = view.link !== null;

  async function openCampaign(organisationId: string) {
    await selectOrganisation({ organisationId });
    if (organisationId === selectedOrganisationId && snapshot?.campaignId) {
      router.push(`/app/campaigns/${snapshot.campaignId}`);
      return;
    }
    router.push(`/app/campaigns?org=${organisationId}`);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Primary Next Step Hero */}
      <section aria-labelledby="next-step-title" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="next-step-title" className="text-sm font-medium text-muted-foreground">
            {t('nextStep')}
          </h2>
          <div className="flex items-center gap-2">
            {activeWorkspace ? (
              <span className="text-xs font-medium text-muted-foreground">
                {activeWorkspace.organisation.name}
              </span>
            ) : null}
            <Badge
              data-testid="current-stage-badge"
              variant={stageBadgeVariant(step, snapshot !== null)}
            >
              {t(`steps.${STEP_LABEL[step]}`)}
            </Badge>
          </div>
        </div>

        <Card
          className={cn(
            'py-0 transition-colors',
            needsClientAction ? 'border-primary/30' : 'border-border',
          )}
        >
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-6">
            <div className="flex min-w-0 gap-4">
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-xl border',
                  needsClientAction
                    ? 'border-primary/25 bg-primary/10 text-primary'
                    : 'border-border bg-muted text-muted-foreground',
                )}
              >
                <ActionIcon className="size-5" />
              </span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg leading-snug font-semibold text-card-foreground">
                    {t(`actions.${view.key}.title`)}
                  </h3>
                  {nextAction.kind === 'review' ? (
                    <ApprovalStatusBadge status={nextAction.status} />
                  ) : null}
                </div>
                <p className="max-w-prose text-sm text-muted-foreground">
                  {t(`actions.${view.key}.description`)}
                </p>
              </div>
            </div>

            {view.link || view.chatLink ? (
              <div className="flex shrink-0 flex-wrap gap-3 sm:justify-end">
                {view.link ? (
                  <Link href={view.link.href} className={buttonVariants({ size: 'lg' })}>
                    {t(`actions.${view.link.key}.link`)}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                ) : null}
                {view.chatLink ? (
                  <Link
                    href="/app/chat"
                    className={buttonVariants({ variant: 'outline', size: 'lg' })}
                  >
                    {t('actions.chat.link')}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </Card>
      </section>

      {/* Compact Key-Metric Overview Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="py-0">
          <div className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{t('overview.stage')}</span>
              <Layers aria-hidden="true" className="size-3.5 text-muted-foreground" />
            </div>
            <p className="text-lg font-semibold text-card-foreground">
              {t(`steps.${STEP_LABEL[step]}`)}
            </p>
            <p className="text-xs text-muted-foreground">
              {snapshot
                ? t('overview.runLabel', { number: snapshot.runNumber })
                : t('overview.noRun')}
            </p>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{t('overview.budget')}</span>
              <CalendarClock aria-hidden="true" className="size-3.5 text-muted-foreground" />
            </div>
            <p className="text-lg font-semibold text-card-foreground tabular-nums">
              {snapshot && snapshot.budget !== null ? (
                <Money amount={snapshot.budget} />
              ) : (
                t('snapshot.notSet')
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {snapshot && snapshot.durationDays !== null
                ? t('snapshot.durationValue', { days: snapshot.durationDays })
                : t('snapshot.notSet')}
            </p>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{t('overview.meta')}</span>
              <Link
                href="/app/settings"
                className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                {t('overview.manageMeta')}
              </Link>
            </div>
            <div className="pt-0.5">
              <Badge variant={snapshot?.metaConnected ? 'success' : 'neutral'}>
                {snapshot?.metaConnected
                  ? t('snapshot.metaConnected')
                  : t('snapshot.metaNotConnected')}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">{activeWorkspace?.organisation.name}</p>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{t('overview.campaigns')}</span>
              <Link
                href="/app/campaigns"
                className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                {t('overview.viewAll')}
              </Link>
            </div>
            <p className="text-lg font-semibold text-card-foreground tabular-nums">
              {workspaces.length}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('overview.campaignsCount', { count: workspaces.length })}
            </p>
          </div>
        </Card>
      </div>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>
              <h2 className="text-base">{t('campaigns.title')}</h2>
            </CardTitle>
            <Link
              href="/app/campaigns"
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {t('overview.viewAll')}
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {workspaces.map((ws) => {
                const isSelected = ws.organisation.id === selectedOrganisationId;
                return (
                  <button
                    key={ws.organisation.id}
                    type="button"
                    onClick={() => void openCampaign(ws.organisation.id)}
                    className={cn(
                      'group flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors first:rounded-t-lg last:rounded-b-lg hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      isSelected && 'bg-muted/30',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground"
                      >
                        <Megaphone className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-card-foreground">
                          {ws.organisation.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {ws.organisation.industry} · {ws.organisation.city}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <Badge variant={stageBadgeVariant(ws.step, ws.hasRun)}>
                        {ws.hasRun ? t(`steps.${STEP_LABEL[ws.step]}`) : t('campaigns.notStarted')}
                      </Badge>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>
              <h2 className="text-base">{t('activity.title')}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('activity.empty')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {activity.map((item) => (
                  <li
                    key={`${item.kind}-${item.at}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-primary"
                      />
                      <span className="truncate text-card-foreground">
                        {t(`activity.items.${item.kind}`)}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {format.dateTime(new Date(item.at), { dateStyle: 'medium' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
