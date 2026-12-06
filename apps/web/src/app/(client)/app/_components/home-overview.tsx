'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { type Step, Stepper } from '@/components/stepper';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getRunProgress,
  type NextAction,
  PROGRESS_STEPS,
  type ProgressStep,
} from '@/lib/data/progress';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** Home's progress for the selected workspace (`null` until the session has one). */
async function readHome() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return getRunProgress(selectedOrganisationId);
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
  const home = useDemoQuery(readHome, []);

  if (home.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={home.retry} />;
  }
  // `null`: no workspace selected yet. A client always has one (the session picks their first
  // organisation), so this is only the moment before the session is read.
  if (home.status === 'loading' || home.data === null) return <LoadingState />;

  const { step, nextAction } = home.data;
  const states = stepStates(step);
  const steps: Step[] = PROGRESS_STEPS.map((id, index) => ({
    label: t(`steps.${STEP_LABEL[id]}`),
    state: states[index] ?? 'upcoming',
  }));
  const view = viewOf(nextAction);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="progress-title" className="flex flex-col gap-4">
        <h2 id="progress-title" className="sr-only">
          {t('progressLabel')}
        </h2>
        <Stepper steps={steps} />
      </section>

      <section aria-labelledby="next-step-title" className="flex flex-col gap-3">
        <h2 id="next-step-title" className="text-sm font-medium text-muted-foreground">
          {t('nextStep')}
        </h2>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                <h3>{t(`actions.${view.key}.title`)}</h3>
              </CardTitle>
              {nextAction.kind === 'review' ? (
                <ApprovalStatusBadge status={nextAction.status} />
              ) : null}
            </div>
            <CardDescription>{t(`actions.${view.key}.description`)}</CardDescription>
          </CardHeader>
          {view.link || view.chatLink ? (
            <CardContent className="flex flex-wrap gap-3">
              {view.link ? (
                <Link href={view.link.href} className={buttonVariants()}>
                  {t(`actions.${view.link.key}.link`)}
                </Link>
              ) : null}
              {view.chatLink ? (
                <Link href="/app/chat" className={buttonVariants({ variant: 'outline' })}>
                  {t('actions.chat.link')}
                </Link>
              ) : null}
            </CardContent>
          ) : null}
        </Card>
      </section>
    </div>
  );
}
