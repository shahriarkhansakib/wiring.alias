'use client';

import { BarChart3, FileText, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { AnalyticsOverviewPanel } from './analytics-overview-panel';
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
    <div className="flex flex-col gap-6 md:flex-row md:gap-8">
      <nav
        aria-label={t('title')}
        className="border-b border-border md:sticky md:top-8 md:w-52 md:shrink-0 md:self-start md:border-b-0"
      >
        <ul className="flex overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'flex w-full items-center gap-2 border-b-2 border-transparent px-3 py-2 text-left text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:rounded-r-md md:border-b-0 md:border-l-2 md:hover:bg-accent',
                    active && 'border-primary font-medium text-foreground md:bg-accent',
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="min-w-0 flex-1">
        {section === 'queue' && <PublishingQueue selectedRunId={selectedRunId} />}
        {section === 'posts' && <PublishedPostsPanel />}
        {section === 'analytics' && <AnalyticsOverviewPanel />}
      </div>
    </div>
  );
}
