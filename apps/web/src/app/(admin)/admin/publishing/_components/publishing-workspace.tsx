'use client';

import type { Organisation } from '@alias/contracts';
import { BarChart3, Building2, FileText, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { fetchOrganisations } from '@/lib/organisations-api';
import { cn } from '@/lib/utils';
import { AnalyticsOverviewPanel } from './analytics-overview-panel';
import { PublishedPostsPanel } from './published-posts-panel';
import { PublishingQueue } from './publishing-queue';

type PublishingSection = 'queue' | 'posts' | 'analytics';

/**
 * Two-column Publishing workspace: left sidebar for M.I.R.A. System 3 sections
 * (Publishing Queue, Published Posts, Analytics Overview) and right content panel.
 * Reads organisations from the real API; empty organisations show empty states.
 */
export function PublishingWorkspace({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminPublishing');
  const [section, setSection] = useState<PublishingSection>('queue');
  const [orgs, setOrgs] = useState<Organisation[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [orgsError, setOrgsError] = useState(false);

  const loadOrgs = useCallback(async () => {
    setLoadingOrgs(true);
    setOrgsError(false);
    try {
      const list = await fetchOrganisations();
      setOrgs(list);
      setSelectedOrgId((prev) =>
        prev && list.some((org) => org.id === prev) ? prev : (list[0]?.id ?? null),
      );
    } catch {
      setOrgsError(true);
    } finally {
      setLoadingOrgs(false);
    }
  }, []);

  useEffect(() => {
    void loadOrgs();
  }, [loadOrgs]);

  const navItems: { id: PublishingSection; label: string; icon: typeof Send }[] = [
    { id: 'queue', label: t('nav.queue'), icon: Send },
    { id: 'posts', label: t('nav.posts'), icon: FileText },
    { id: 'analytics', label: t('nav.analytics'), icon: BarChart3 },
  ];

  const renderOrganisationPanel = (content: (orgId: string) => React.ReactNode) => {
    if (loadingOrgs) return <LoadingState />;
    if (orgsError) return <ErrorState message={t('loadError')} onRetry={loadOrgs} />;
    if (!selectedOrgId) {
      return (
        <EmptyState icon={Building2} title={t('noOrgTitle')} description={t('noOrgDescription')} />
      );
    }
    return content(selectedOrgId);
  };

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr]">
      <nav aria-label={t('title')} className="flex flex-col gap-3">
        {orgs.length > 0 && (
          <select
            aria-label={t('orgLabel')}
            value={selectedOrgId ?? ''}
            onChange={(e) => setSelectedOrgId(e.target.value || null)}
            className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
          >
            {orgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        )}

        <div className="flex flex-col gap-1">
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
        </div>
      </nav>

      <div className="min-w-0">
        {section === 'queue' && <PublishingQueue selectedRunId={selectedRunId} />}
        {section === 'posts' &&
          renderOrganisationPanel((orgId) => <PublishedPostsPanel organisationId={orgId} />)}
        {section === 'analytics' &&
          renderOrganisationPanel((orgId) => <AnalyticsOverviewPanel organisationId={orgId} />)}
      </div>
    </div>
  );
}
