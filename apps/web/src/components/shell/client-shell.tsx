'use client';

import { BookOpen, House, Megaphone, MessageCircle, Settings } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, Suspense, useEffect } from 'react';
import { WorkspaceProvider } from '@/components/workspace-provider';
import { recordClientReturnPath } from '@/lib/client-inbox-return';
import { type ClientShellStatus, getClientShellStatus } from '@/lib/data/progress';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { AppShell } from './app-shell';
import { CampaignNav } from './campaign-nav';
import { isCurrentPath, type NavItem } from './nav-link';
import { WorkspaceSwitcher } from './workspace-switcher';

/** Routes that belong to the Campaign section (D16). */
export const CAMPAIGN_PREFIXES = ['/app/campaigns', '/app/history'] as const;

/** The Campaign section's pages, shown in `CampaignNav` and `NavSheet`. */
const CAMPAIGN_NAV = [
  { href: '/app/campaigns', key: 'campaigns', icon: Megaphone },
  { href: '/app/history', key: 'history', icon: BookOpen },
] as const;

/** The client area's four top-level pages (D16). */
const CLIENT_NAV = [
  { href: '/app', key: 'home', icon: House, exact: true },
  { href: '/app/chat', key: 'chat', icon: MessageCircle },
  {
    href: '/app/campaigns',
    key: 'campaign',
    icon: Megaphone,
    matchPrefixes: CAMPAIGN_PREFIXES,
  },
  { href: '/app/settings', key: 'settings', icon: Settings },
] as const;

async function readShellStatus(): Promise<ClientShellStatus | null> {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return getClientShellStatus(selectedOrganisationId);
}

/** Records the current non-Inbox `/app/*` URL (with query params) for Inbox's back link. */
function ClientInboxReturnTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    if (pathname === '/app/chat') return;
    recordClientReturnPath(search ? `${pathname}?${search}` : pathname);
  }, [pathname, search]);

  return null;
}

/**
 * The client area's frame (mobile-first): `AppShell` at `client` width (`max-w-5xl`) with the
 * workspace switcher in the top bar, four top-level tabs with attention indicators, and a
 * workflow-ordered `CampaignNav` sidebar on Campaign routes.
 */
export function ClientShell({ children }: { children: ReactNode }) {
  const t = useTranslations('clientShell');
  const pathname = usePathname();
  const statusQuery = useDemoQuery(readShellStatus, []);
  const status = statusQuery.status === 'success' ? statusQuery.data : null;

  const campaignItems: NavItem[] = CAMPAIGN_NAV.map(({ key, ...item }) => ({
    ...item,
    label: t(`nav.${key}`),
    indicator: status && key !== 'history' ? status.campaignSteps[key] : undefined,
  }));

  const campaignNeedsAttention = status?.progress.nextAction.kind === 'review';
  const metaNeedsAttention = status?.progress.nextAction.kind === 'connect_meta';
  const chatNeedsAttention = Boolean(status?.hasStaffReply);

  const items: NavItem[] = CLIENT_NAV.map((entry) => {
    const href = entry.href;
    const indicator =
      entry.key === 'campaign' && campaignNeedsAttention
        ? 'attention'
        : entry.key === 'settings' && metaNeedsAttention
          ? 'attention'
          : entry.key === 'chat' && chatNeedsAttention
            ? 'attention'
            : undefined;
    const base: NavItem = {
      href,
      icon: entry.icon,
      label: t(`nav.${entry.key}`),
      exact: 'exact' in entry ? entry.exact : undefined,
      matchPrefixes: 'matchPrefixes' in entry ? entry.matchPrefixes : undefined,
      indicator,
    };
    return base;
  });

  const inLegacyCampaignSubpage = isCurrentPath(pathname, {
    href: '/app/history',
    matchPrefixes: ['/app/history'],
  });

  const campaignHeading =
    status?.runNumber != null
      ? t('runContext', { number: status.runNumber, name: status.organisationName })
      : (status?.organisationName ?? t('nav.campaign'));

  // Full-page Inbox hides main client navigation; DemoToolbar (in root layout) and "Return to
  // home" inside Inbox remain visible, using full-bleed viewport sizing like Admin Inbox.
  if (pathname === '/app/chat') {
    return (
      <WorkspaceProvider>
        <main className="flex min-h-[calc(100dvh-var(--demo-toolbar-h,0px))] w-full flex-col lg:h-[calc(100dvh-var(--demo-toolbar-h,0px))] lg:overflow-hidden">
          {children}
        </main>
      </WorkspaceProvider>
    );
  }

  return (
    <WorkspaceProvider>
      <Suspense fallback={null}>
        <ClientInboxReturnTracker />
      </Suspense>
      <AppShell
        width="client"
        homeHref="/app"
        wordmark={t('wordmark')}
        navLabel={t('navLabel')}
        menuTitle={t('menuTitle')}
        menuDescription={t('menuDescription')}
        openMenu={t('openMenu')}
        headerSlot={<WorkspaceSwitcher />}
        items={items}
      >
        {inLegacyCampaignSubpage ? (
          <div className="flex flex-col gap-6 md:flex-row md:gap-8">
            <CampaignNav
              items={campaignItems}
              label={t('campaignNavLabel')}
              heading={campaignHeading}
            />
            <div className="min-w-0 flex-1">{children}</div>
          </div>
        ) : (
          children
        )}
      </AppShell>
    </WorkspaceProvider>
  );
}
