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

/** The Campaign section's pages, shown in `CampaignNav` and grouped under Campaign in `NavSheet`. */
const CAMPAIGN_NAV = [
  { href: '/app/campaigns', key: 'campaigns', icon: Megaphone },
  { href: '/app/brief', key: 'brief', icon: FileText },
  { href: '/app/plan', key: 'plan', icon: PiggyBank },
  { href: '/app/creatives', key: 'creatives', icon: Images },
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

/**
 * The client area's frame (mobile-first): `AppShell` at `client` width (`max-w-5xl`) with the
 * workspace switcher in the top bar, four top-level tabs and a `CampaignNav` sidebar on Campaign
 * routes.
 */
export function ClientShell({ children }: { children: ReactNode }) {
  const t = useTranslations('clientShell');
  const pathname = usePathname();

  const campaignItems: NavItem[] = CAMPAIGN_NAV.map(({ key, ...item }) => ({
    ...item,
    label: t(`nav.${key}`),
  }));

  const items: NavItem[] = CLIENT_NAV.map((entry) => {
    const base: NavItem = {
      href: entry.href,
      icon: entry.icon,
      label: t(`nav.${entry.key}`),
      exact: 'exact' in entry ? entry.exact : undefined,
      matchPrefixes: 'matchPrefixes' in entry ? entry.matchPrefixes : undefined,
      children: 'hasCampaignChildren' in entry ? campaignItems : undefined,
    };
    return base;
  });

  const inCampaignSection = isCurrentPath(pathname, {
    href: '/app/campaigns',
    matchPrefixes: CAMPAIGN_PREFIXES,
  });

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
            heading={t('nav.campaign')}
          />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      ) : (
        children
      )}
    </AppShell>
  );
}
