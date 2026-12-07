'use client';

import { PlugZap, Send } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { DetailField } from '@/app/_components/detail-field';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { listPublishingQueue, type PublishingItem, publishCampaign } from '@/lib/data/campaigns';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

/** Where a queue item is: published, ready, or blocked until the client connects Meta (D9). */
function itemStateKey(item: PublishingItem) {
  if (item.campaign) return 'published' as const;
  return item.metaConnection.status === 'connected' ? ('ready' as const) : ('blocked' as const);
}

/**
 * The publishing queue: runs whose creatives the client approved, each with the client's Meta
 * connection (rows carry no buttons). For the selected run, **one** primary action: **Publish to
 * Meta** (the shared delay, "Publishing…"), then a link to the live campaign. Not connected: a
 * blocked state and no publish button (D9).
 */
export function PublishingQueue({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminPublishing');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const queue = useDemoQuery(listPublishingQueue, []);
  const [publishingRunId, setPublishingRunId] = useState<string | null>(null);

  if (queue.status === 'loading') return <LoadingState />;
  if (queue.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={queue.retry} />;
  if (queue.data.length === 0) {
    return <EmptyState icon={Send} title={t('emptyTitle')} description={t('emptyDescription')} />;
  }

  const items = queue.data;
  const selected: PublishingItem | undefined =
    items.find((item) => item.run.id === selectedRunId) ?? items[0];
  if (!selected) return null;
  const isPublishing = publishingRunId === selected.run.id;
  const connection = selected.metaConnection;

  async function publish(runId: string) {
    setPublishingRunId(runId);
    try {
      await publishCampaign({ runId });
      toast.success(t('published'));
    } catch {
      toast.error(t('publishError'));
    } finally {
      setPublishingRunId(null);
    }
  }

  let body: ReactNode;
  if (selected.campaign) {
    body = (
      <div className="flex flex-col items-start gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <CampaignStatusBadge status={selected.campaign.status} />
          <p className="text-sm text-muted-foreground">
            {t('liveSince', {
              date: format.dateTime(new Date(selected.campaign.publishedAt), {
                dateStyle: 'medium',
              }),
            })}
          </p>
        </div>
        <Link href={`/admin/campaigns/${selected.campaign.id}`} className={buttonVariants()}>
          {t('openCampaign')}
        </Link>
      </div>
    );
  } else if (connection.status !== 'connected') {
    body = (
      <EmptyState icon={PlugZap} title={t('blockedTitle')} description={t('blockedDescription')} />
    );
  } else {
    body = (
      <div className="flex flex-col items-start gap-4">
        <p className="text-sm text-muted-foreground">{t('publishDescription')}</p>
        <Button loading={isPublishing} onClick={() => publish(selected.run.id)}>
          {isPublishing ? t('publishing') : t('publish')}
        </Button>
        {isPublishing ? <LoadingState label={t('publishing')} /> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground">{t('intro')}</p>
      <div className="grid gap-6 lg:grid-cols-3">
        <nav aria-label={t('queueLabel')} className="lg:col-span-1">
          <ul className="flex flex-col gap-2">
            {items.map((item) => {
              const isSelected = item.run.id === selected.run.id;
              return (
                <li key={item.run.id}>
                  <Link
                    href={`/admin/publishing?run=${item.run.id}`}
                    scroll={false}
                    aria-current={isSelected ? 'true' : undefined}
                    className={cn(
                      'flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-muted',
                      isSelected && 'border-primary bg-muted font-medium',
                    )}
                  >
                    <span>{item.organisation.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('itemLine', {
                        number: item.run.number,
                        state: t(`item.${itemStateKey(item)}`),
                      })}
                    </span>
                    <Badge
                      variant={item.metaConnection.status === 'connected' ? 'success' : 'warning'}
                      className="self-start"
                    >
                      {labels(`metaStatus.${item.metaConnection.status}`)}
                    </Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              <h2>{selected.organisation.name}</h2>
            </CardTitle>
            <CardDescription>
              {t('creativesLine', {
                version: selected.creativeSet.version,
                count: selected.creativeSet.creatives.length,
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {connection.status === 'connected' ? (
              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailField label={t('adAccount')}>
                  {connection.adAccountName} ({connection.adAccountId})
                </DetailField>
                <DetailField label={t('page')}>{connection.pageName}</DetailField>
              </dl>
            ) : null}
            {body}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
