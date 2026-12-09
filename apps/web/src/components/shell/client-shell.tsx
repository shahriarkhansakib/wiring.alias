'use client';

import {
  BookOpen,
  FileText,
  House,
  Images,
  Megaphone,
  MessageCircle,
  PiggyBank,
  Settings,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { type ClientShellStatus, getClientShellStatus } from '@/lib/data/progress';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { AppShell } from './app-shell';
import { CampaignNav } from './campaign-nav';
import { isCurrentPath, type NavItem } from './nav-link';
import { WorkspaceSwitcher } from './workspace-switcher';

/** Routes that belong to the Campaign section (D16). */
export const CAMPAIGN_PREFIXES = [
  '/app/campaigns',
  '/app/brief',
  '/app/plan',
  '/app/creatives',
  '/app/history',
] as const;

/** The Campaign section's pages in workflow order, shown in `CampaignNav` and `NavSheet`. */
const CAMPAIGN_NAV = [
  { href: '/app/brief', key: 'brief', icon: FileText },
  { href: '/app/plan', key: 'plan', icon: PiggyBank },
  { href: '/app/creatives', key: 'creatives', icon: Images },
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
    hasCampaignChildren: true,
  },
  { href: '/app/settings', key: 'settings', icon: Settings },
] as const;

async function readShellStatus(): Promise<ClientShellStatus | null> {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  return getClientShellStatus(selectedOrganisationId);
}

function activeCampaignHref(status: ClientShellStatus | null): string {
  if (!status || status.hasCampaign) return '/app/campaigns';
  switch (status.progress.step) {
    case 'brief':
      return '/app/brief';
    case 'plan':
      return '/app/plan';
    case 'creatives':
      return '/app/creatives';
    default:
      return '/app/campaigns';
  }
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
    const href = entry.key === 'campaign' ? activeCampaignHref(status) : entry.href;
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
      children: 'hasCampaignChildren' in entry ? campaignItems : undefined,
      indicator,
    };
    return base;
  });

  const inCampaignSection = isCurrentPath(pathname, {
    href: '/app/campaigns',
    matchPrefixes: CAMPAIGN_PREFIXES,
  });

  const campaignHeading =
    status?.runNumber != null
      ? t('runContext', { number: status.runNumber, name: status.organisationName })
      : (status?.organisationName ?? t('nav.campaign'));

  return (
    <AppShell
      width="client"
      homeHref="/app"
      wordmark={t('wordmark')}
      navLabel={t('navLabel')}
      menuTitle={t('menuTitle')}
      menuDescription={t('menuDescription')}
      openMenu={t('openMenu')}
      items={items}
      headerSlot={<WorkspaceSwitcher />}
    >
      {inCampaignSection ? (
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
  );
}
