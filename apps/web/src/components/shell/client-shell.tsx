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
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AppShell } from './app-shell';
import type { NavItem } from './nav-link';
import { WorkspaceSwitcher } from './workspace-switcher';

/** The client area's pages, in the order of the map's navigation diagram. */
const CLIENT_NAV = [
  { href: '/app', key: 'home', icon: House, exact: true },
  { href: '/app/chat', key: 'chat', icon: MessageCircle },
  { href: '/app/brief', key: 'brief', icon: FileText },
  { href: '/app/plan', key: 'plan', icon: PiggyBank },
  { href: '/app/creatives', key: 'creatives', icon: Images },
  { href: '/app/campaigns', key: 'campaigns', icon: Megaphone },
  { href: '/app/history', key: 'history', icon: BookOpen },
  { href: '/app/settings', key: 'settings', icon: Settings },
] as const;

/**
 * The client area's frame (mobile-first): `AppShell` at `client` width (`max-w-5xl`) with the
 * workspace switcher in the top bar.
 */
export function ClientShell({ children }: { children: ReactNode }) {
  const t = useTranslations('clientShell');
  const items: NavItem[] = CLIENT_NAV.map(({ key, ...item }) => ({
    ...item,
    label: t(`nav.${key}`),
  }));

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
      {children}
    </AppShell>
  );
}
