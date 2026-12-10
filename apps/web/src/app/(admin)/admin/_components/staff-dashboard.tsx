'use client';

import { FileCheck2, FolderKanban, MessageSquare, Search, Users } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import {
  type DashboardStats,
  getDashboardStats,
  getStaffWork,
  type StaffWork,
  type StaffWorkScope,
} from '@/lib/data/work-queue';

const STAT_CARDS: {
  key: keyof DashboardStats;
  icon: typeof Users;
}[] = [
  { key: 'totalClients', icon: Users },
  { key: 'totalCampaigns', icon: FolderKanban },
  { key: 'activeConversations', icon: MessageSquare },
  { key: 'completedResearch', icon: Search },
  { key: 'completedBriefs', icon: FileCheck2 },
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
        <p className="text-muted-foreground">{t('intro')}</p>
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
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {STAT_CARDS.map(({ key, icon: Icon }) => (
            <li key={key}>
              <Card size="sm" className="h-full px-3">
                <dl className="flex flex-col gap-1">
                  <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{t(`stats.${key}`)}</span>
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  </dt>
                  <dd className="text-xl font-semibold tabular-nums">{stats[key]}</dd>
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
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cardsOf(work).map((card) => {
            const count = work[card.key];
            return (
              <li key={card.key}>
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle>
                      <h3>{t(`cards.${card.key}.title`)}</h3>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col items-start gap-4">
                    <Badge variant={count > 0 ? 'warning' : 'neutral'}>
                      {t('count', { count })}
                    </Badge>
                    <Link
                      href={card.href}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {card.linkKey === 'linkNone'
                        ? t('cards.briefsToReview.linkNone')
                        : t(`cards.${card.key}.link`)}
                    </Link>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
