'use client';

import type { MetaPlatform } from '@alias/contracts';
import { FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getPublishedPosts, publishPost } from '@/lib/data/publishing';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** Panel for viewing published/scheduled Meta posts and publishing new ones. */
export function PublishedPostsPanel() {
  const t = useTranslations('adminPublishing.posts');
  const posts = useDemoQuery(() => getPublishedPosts(), []);

  const [campaignId, setCampaignId] = useState('camp-shapla');
  const [platform, setPlatform] = useState<MetaPlatform>('facebook');
  const [content, setContent] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!campaignId.trim() || !content.trim()) {
      toast.error(t('validationError'));
      return;
    }
    setSubmitting(true);
    try {
      await publishPost({
        campaignId: campaignId.trim(),
        platform,
        content: content.trim(),
        ...(scheduledAt.trim() ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
      });
      setContent('');
      setScheduledAt('');
      toast.success(t('publishSuccess'));
      posts.retry();
    } catch {
      toast.error(t('publishError'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('formTitle')}</CardTitle>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="publish-campaign-id">{t('campaignLabel')}</Label>
                <Input
                  id="publish-campaign-id"
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="publish-platform">{t('platformLabel')}</Label>
                <select
                  id="publish-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as MetaPlatform)}
                  className="border-input bg-background h-9 rounded-md border px-3 text-sm"
                >
                  <option value="facebook">Facebook</option>
                  <option value="instagram">Instagram</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="publish-content">{t('contentLabel')}</Label>
              <Textarea
                id="publish-content"
                rows={3}
                placeholder={t('contentPlaceholder')}
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label htmlFor="publish-schedule">{t('scheduleLabel')}</Label>
              <Input
                id="publish-schedule"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>

            <div>
              <Button type="submit" disabled={submitting}>
                {submitting ? t('submitting') : t('submit')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {posts.status === 'loading' && <LoadingState />}
      {posts.status === 'error' && <ErrorState message={t('publishError')} onRetry={posts.retry} />}
      {posts.status === 'success' && posts.data.length === 0 && (
        <EmptyState icon={FileText} title={t('emptyTitle')} description={t('emptyDescription')} />
      )}
      {posts.status === 'success' && posts.data.length > 0 && (
        <div className="flex flex-col gap-3">
          {posts.data.map((post) => (
            <Card key={post.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">{post.platform}</Badge>
                    <Badge
                      variant={
                        post.status === 'published'
                          ? 'success'
                          : post.status === 'failed'
                            ? 'destructive'
                            : 'info'
                      }
                    >
                      {post.status}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground text-xs">
                    {post.publishedAt ?? post.scheduledAt ?? ''}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm whitespace-pre-wrap">{post.content}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
