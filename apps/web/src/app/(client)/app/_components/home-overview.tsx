'use client';

import {
  ArrowRight,
  CircleCheck,
  FileText,
  Hourglass,
  Images,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  PiggyBank,
  PlugZap,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { type Step, Stepper } from '@/components/stepper';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getHomeOverview,
  type NextAction,
  PROGRESS_STEPS,
  type ProgressStep,
} from '@/lib/data/progress';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** Home's overview for the selected workspace (`null` until the session has one). */
async function readHome() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return getHomeOverview(selectedOrganisationId);
}

function stepHref(step: ProgressStep, campaignId: string | null): string {
  switch (step) {
    case 'chat':
      return '/app/chat';
    case 'brief':
      return '/app/brief';
    case 'plan':
      return '/app/plan';
    case 'creatives':
      return '/app/creatives';
    case 'connect_meta':
      return '/app/settings';
    case 'live':
    case 'results':
      return campaignId ? `/app/campaigns/${campaignId}` : '/app/campaigns';
  }
}

/** The Stepper's label keys (D13), by step. */
const STEP_LABEL = {
  chat: 'chat',
  brief: 'brief',
  plan: 'plan',
  creatives: 'creatives',
  connect_meta: 'connectMeta',
  live: 'live',
  results: 'results',
} as const satisfies Record<ProgressStep, string>;

/** Steps before the current one are complete, the ones after it upcoming. */
function stepStates(current: ProgressStep): Step['state'][] {
  const currentIndex = PROGRESS_STEPS.indexOf(current);
  return PROGRESS_STEPS.map((_, index) => {
    if (index < currentIndex) return 'complete';
    return index === currentIndex ? 'current' : 'upcoming';
  });
}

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
  /** A secondary link to the chat while the brief is being prepared (the plan's table). */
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
const REVIEW_PATH = {
  brief: '/app/brief',
  plan: '/app/plan',
  creatives: '/app/creatives',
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

function viewOf(action: NextAction): NextActionView {
  switch (action.kind) {
    case 'chat':
      return withLink('chat', '/app/chat');
    case 'no_conversation':
      return { key: 'noConversation', link: null, chatLink: false };
    case 'preparing':
      return { key: PREPARING_KEY[action.output], link: null, chatLink: action.output === 'brief' };
    case 'review':
      return withLink(REVIEW_KEY[action.output], REVIEW_PATH[action.output]);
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

/**
 * Home (`/app`): the current run's Stepper (D13) and **one** next-action card. Its link is the
 * view's one primary action; while the Alias team is working there is none.
 */
export function HomeOverview() {
  const t = useTranslations('clientHome');
  const format = useFormatter();
  const home = useDemoQuery(readHome, []);

  if (home.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={home.retry} />;
  }
  // `null`: no workspace selected yet. A client always has one (the session picks their first
  // organisation), so this is only the moment before the session is read.
  if (home.status === 'loading' || home.data === null) return <LoadingState />;

  const { progress, snapshot, activity } = home.data;
  const { step, nextAction } = progress;
  const states = stepStates(step);
  const steps: Step[] = PROGRESS_STEPS.map((id, index) => ({
    label: t(`steps.${STEP_LABEL[id]}`),
    state: states[index] ?? 'upcoming',
    href: stepHref(id, snapshot?.campaignId ?? null),
  }));
  const view = viewOf(nextAction);
  const ActionIcon = ACTION_ICON[view.key];
  const currentNumber = PROGRESS_STEPS.indexOf(step) + 1;

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="progress-title"
        className="flex flex-col gap-6 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="progress-title" className="text-sm font-semibold text-card-foreground">
            {t('progressLabel')}
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {t('progressSummary', {
              current: currentNumber,
              total: PROGRESS_STEPS.length,
              label: t(`steps.${STEP_LABEL[step]}`),
            })}
          </p>
        </div>
        <Stepper steps={steps} />
      </section>

      <section aria-labelledby="next-step-title" className="flex flex-col gap-3">
        <h2 id="next-step-title" className="text-sm font-medium text-muted-foreground">
          {t('nextStep')}
        </h2>
        <Card className="py-0">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-6">
            <div className="flex min-w-0 gap-4">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground"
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

      {snapshot ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-base">{t('snapshot.title', { number: snapshot.runNumber })}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">{t('snapshot.budget')}</dt>
                  <dd className="font-medium">
                    {snapshot.budget !== null ? (
                      <Money amount={snapshot.budget} />
                    ) : (
                      t('snapshot.notSet')
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t('snapshot.duration')}</dt>
                  <dd className="font-medium">
                    {snapshot.durationDays !== null
                      ? t('snapshot.durationValue', { days: snapshot.durationDays })
                      : t('snapshot.notSet')}
                  </dd>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2 pt-1">
                  <dt className="text-muted-foreground">{t('snapshot.meta')}</dt>
                  <dd>
                    <Badge variant={snapshot.metaConnected ? 'success' : 'neutral'}>
                      {snapshot.metaConnected
                        ? t('snapshot.metaConnected')
                        : t('snapshot.metaNotConnected')}
                    </Badge>
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                {snapshot.briefApproved ? (
                  <Link
                    href="/app/brief"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    <CircleCheck aria-hidden="true" className="size-3.5" />
                    {t('steps.brief')}
                  </Link>
                ) : null}
                {snapshot.planApproved ? (
                  <Link
                    href="/app/plan"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    <CircleCheck aria-hidden="true" className="size-3.5" />
                    {t('steps.plan')}
                  </Link>
                ) : null}
                {snapshot.creativesApproved ? (
                  <Link
                    href="/app/creatives"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    <CircleCheck aria-hidden="true" className="size-3.5" />
                    {t('steps.creatives')}
                  </Link>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-base">{t('activity.title')}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('activity.empty')}</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {activity.map((item) => (
                    <li
                      key={`${item.kind}-${item.at}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span>{t(`activity.items.${item.kind}`)}</span>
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
      ) : null}
    </div>
  );
}
