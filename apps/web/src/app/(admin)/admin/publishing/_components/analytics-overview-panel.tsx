'use client';

import type {
  ApiAnalyticsOverviewResponse,
  ApiPostAnalyticsResponse,
  PublishingMetaPlatform,
} from '@alias/contracts';
import { BarChart3 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getAnalyticsOverviewApi, listPostAnalyticsApi } from '@/lib/publishing-api';

/** Analytics overview and post-level timeline panel backed by the real API. */
export function AnalyticsOverviewPanel({ organisationId }: { organisationId: string }) {
  const t = useTranslations('adminPublishing.analytics');
  const [platform, setPlatform] = useState<PublishingMetaPlatform | 'all'>('all');
  const [overview, setOverview] = useState<ApiAnalyticsOverviewResponse | null>(null);
  const [posts, setPosts] = useState<ApiPostAnalyticsResponse[]>([]);
  const [status, setStatus] = useState<'loading' | 'error' | 'success'>('loading');

  const loadAnalytics = useCallback(async () => {
    setStatus('loading');
    try {
      const [overviewData, postsData] = await Promise.all([
        getAnalyticsOverviewApi(organisationId, platform),
        listPostAnalyticsApi(organisationId, platform),
      ]);
      setOverview(overviewData);
      setPosts(postsData);
      setStatus('success');
    } catch {
      setStatus('error');
    }
  }, [organisationId, platform]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{t('title')}</h2>
          <p className="text-muted-foreground text-sm">{t('description')}</p>
        </div>
        <select
          aria-label={t('title')}
          value={platform}
          onChange={(e) => setPlatform(e.target.value as PublishingMetaPlatform | 'all')}
          className="border-input bg-background h-9 rounded-md border px-3 text-sm"
        >
          <option value="all">{t('platformAll')}</option>
          <option value="facebook">Facebook</option>
          <option value="instagram">Instagram</option>
        </select>
      </div>

      {status === 'loading' && <LoadingState />}
      {status === 'error' && <ErrorState message={t('loadError')} onRetry={loadAnalytics} />}
      {status === 'success' && overview && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{t('totalPosts')}</CardDescription>
                <CardTitle className="text-2xl">{overview.totalPosts}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{t('impressions')}</CardDescription>
                <CardTitle className="text-2xl">{overview.impressions.toLocaleString()}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{t('reach')}</CardDescription>
                <CardTitle className="text-2xl">{overview.reach.toLocaleString()}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{t('engagementRate')}</CardDescription>
                <CardTitle className="text-2xl">{overview.engagementRate}%</CardTitle>
              </CardHeader>
            </Card>
          </div>

          {posts.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title={t('emptyTitle')}
              description={t('emptyDescription')}
            />
          ) : (
            <div className="flex flex-col gap-4">
              <h3 className="text-base font-medium">{t('postBreakdownTitle')}</h3>
              {posts.map((item) => (
                <Card key={item.postId}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{item.platform}</Badge>
                        <span className="font-mono text-xs">{item.postId}</span>
                      </div>
                      <Badge variant="success">{item.engagementRate}%</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <div className="text-muted-foreground flex flex-wrap gap-4 text-xs">
                      <span>
                        {t('likesLabel')}: {item.likes}
                      </span>
                      <span>
                        {t('commentsLabel')}: {item.comments}
                      </span>
                      <span>
                        {t('sharesLabel')}: {item.shares}
                      </span>
                      <span>
                        {t('clicksLabel')}: {item.clicks}
                      </span>
                    </div>
                    {item.timeline.length > 0 && (
                      <div className="border-t pt-2">
                        <div className="flex flex-col gap-1">
                          {item.timeline.map((point) => (
                            <div
                              key={point.date}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-muted-foreground">{point.date}</span>
                              <span>
                                {point.impressions.toLocaleString()} /{' '}
                                {point.reach.toLocaleString()} ({point.engagementRate}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
