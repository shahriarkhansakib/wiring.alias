'use client';

import { BarChart3, FileText, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { PublishedPostsPanel } from './published-posts-panel';
import { PublishingQueue } from './publishing-queue';

type PublishingSection = 'queue' | 'posts' | 'analytics';

/**
 * Two-column Publishing workspace: left sidebar for M.I.R.A. System 3 sections
 * (Publishing Queue, Published Posts, Analytics Overview) and right content panel.
 */
export function PublishingWorkspace({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminPublishing');
  const [section, setSection] = useState<PublishingSection>('queue');

  const navItems: { id: PublishingSection; label: string; icon: typeof Send }[] = [
    { id: 'queue', label: t('nav.queue'), icon: Send },
    { id: 'posts', label: t('nav.posts'), icon: FileText },
    { id: 'analytics', label: t('nav.analytics'), icon: BarChart3 },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr]">
      <nav aria-label={t('title')} className="flex flex-col gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="min-w-0">
        {section === 'queue' && <PublishingQueue selectedRunId={selectedRunId} />}
        {section === 'posts' && <PublishedPostsPanel />}
        {section === 'analytics' && (
          <Card>
            <CardHeader>
              <CardTitle>{t('analyticsPlaceholder.title')}</CardTitle>
              <CardDescription>{t('analyticsPlaceholder.description')}</CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        )}
      </div>
    </div>
  );
}
