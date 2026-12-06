'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { getStaffWork, type StaffWork } from '@/lib/data/work-queue';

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
 * linking to where the work is. The one primary action is **Open inbox**.
 */
export function StaffDashboard() {
  const t = useTranslations('adminDashboard');
  const work = useDemoQuery(getStaffWork, []);

  if (work.status === 'loading') return <LoadingState />;
  if (work.status === 'error') return <ErrorState message={t('loadError')} onRetry={work.retry} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted-foreground">{t('intro')}</p>
        <Link href="/admin/inbox" className={buttonVariants()}>
          {t('openInbox')}
        </Link>
      </div>
      <section aria-labelledby="work-title">
        <h2 id="work-title" className="sr-only">
          {t('cardsLabel')}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cardsOf(work.data).map((card) => {
            const count = work.data[card.key];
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
