'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card } from '@/components/ui/card';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import {
  type DashboardStats,
  getDashboardStats,
  getStaffWork,
  type StaffWork,
  type StaffWorkScope,
} from '@/lib/data/work-queue';
import { cn } from '@/lib/utils';

const STAT_KEYS: (keyof DashboardStats)[] = [
  'totalClients',
  'totalCampaigns',
  'activeConversations',
  'completedResearch',
  'completedBriefs',
];

type CardKey =
  | 'chatsWaiting'
  | 'briefsToReview'
  | 'plansToWork'
  | 'creativesToWork'
  | 'readyToPublish';

/** Where each card's work is. Briefs have no list (D4): the card opens the oldest one waiting. */
function cardsOf(work: StaffWork): { key: CardKey; href: string; linkKey: 'link' | 'linkNone' }[] {
  const brief = work.firstBriefToReviewId;
  return [
    { key: 'chatsWaiting', href: '/admin/inbox', linkKey: 'link' },
    brief
      ? { key: 'briefsToReview', href: `/admin/briefs/${brief}`, linkKey: 'link' }
      : { key: 'briefsToReview', href: '/admin/clients', linkKey: 'linkNone' },
    { key: 'plansToWork', href: '/admin/planner', linkKey: 'link' },
    { key: 'creativesToWork', href: '/admin/studio', linkKey: 'link' },
    { key: 'readyToPublish', href: '/admin/publishing', linkKey: 'link' },
  ];
}

/**
 * The dashboard's five counts, scoped to the clients the staff member may see (D2), each a card
 * linking to where the work is. Admins can filter between all clients and their assigned clients;
 * the one primary action is **Open inbox**.
 */
export function StaffDashboard() {
  const t = useTranslations('adminDashboard');
  const [scope, setScope] = useState<StaffWorkScope>('all');
  const result = useDemoQuery(
    () => Promise.all([getStaffWork({ scope }), getDashboardStats({ scope }), getSession()]),
    [scope],
  );

  if (result.status === 'loading') return <LoadingState />;
  if (result.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={result.retry} />;
  }

  const [work, stats, session] = result.data;
  const isAdmin = session.persona?.role === 'admin';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">{t('intro')}</p>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <fieldset aria-label={t('filterLabel')} className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={scope === 'all' ? 'secondary' : 'outline'}
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
              >
                {t('filterAll')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={scope === 'mine' ? 'secondary' : 'outline'}
                aria-pressed={scope === 'mine'}
                onClick={() => setScope('mine')}
              >
                {t('filterMine')}
              </Button>
            </fieldset>
          ) : null}
          <Link href="/admin/inbox" className={buttonVariants()}>
            {t('openInbox')}
          </Link>
        </div>
      </div>

      <section aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">
          {t('statsLabel')}
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {STAT_KEYS.map((key) => (
            <li key={key}>
              <Card className="h-full py-0">
                <dl className="flex h-full flex-col justify-between gap-2 p-4">
                  <dt className="text-xs font-medium text-muted-foreground">{t(`stats.${key}`)}</dt>
                  <dd className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
                    {stats[key]}
                  </dd>
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="work-title">
        <h2 id="work-title" className="sr-only">
          {t('cardsLabel')}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cardsOf(work).map((card) => {
            const count = work[card.key];
            return (
              <li key={card.key}>
                <Card
                  className={cn(
                    'h-full py-0 transition-colors hover:border-foreground/20',
                    count > 0 && 'border-warning/35',
                  )}
                >
                  <div className="flex h-full flex-col justify-between gap-4 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-semibold text-card-foreground">
                        {t(`cards.${card.key}.title`)}
                      </h3>
                      <Badge variant={count > 0 ? 'warning' : 'neutral'}>
                        {t('count', { count })}
                      </Badge>
                    </div>
                    <div>
                      <Link
                        href={card.href}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        {card.linkKey === 'linkNone'
                          ? t('cards.briefsToReview.linkNone')
                          : t(`cards.${card.key}.link`)}
                      </Link>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
