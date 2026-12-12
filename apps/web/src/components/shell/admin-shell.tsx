'use client';

import {
  Building2,
  Clapperboard,
  Inbox,
  LayoutDashboard,
  Megaphone,
  PiggyBank,
  Send,
  UsersRound,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { AppShell } from './app-shell';
import type { NavItem } from './nav-link';

type AdminNavEntry = Omit<NavItem, 'label' | 'group'> & {
  key:
    | 'dashboard'
    | 'inbox'
    | 'clients'
    | 'campaign'
    | 'planner'
    | 'studio'
    | 'publishing'
    | 'staff';
  groupKey: 'navigation' | 'marketing' | 'team';
  /** Hidden from operators (Q2). */
  adminsOnly?: boolean;
};

/** The admin panel's sections, organized into logical SaaS groups. */
const ADMIN_NAV: AdminNavEntry[] = [
  { href: '/admin', key: 'dashboard', groupKey: 'navigation', icon: LayoutDashboard, exact: true },
  { href: '/admin/inbox', key: 'inbox', groupKey: 'navigation', icon: Inbox },
  { href: '/admin/clients', key: 'clients', groupKey: 'navigation', icon: Building2 },
  { href: '/admin/campaign', key: 'campaign', groupKey: 'marketing', icon: Megaphone },
  { href: '/admin/planner', key: 'planner', groupKey: 'marketing', icon: PiggyBank },
  { href: '/admin/studio', key: 'studio', groupKey: 'marketing', icon: Clapperboard },
  { href: '/admin/publishing', key: 'publishing', groupKey: 'marketing', icon: Send },
  { href: '/admin/staff', key: 'staff', groupKey: 'team', icon: UsersRound, adminsOnly: true },
];

/**
 * The admin panel's frame: `AppShell` at `admin` width (`max-w-6xl`), without the workspace
 * switcher, showing grouped vertical navigation in the left sidebar and filtering out
 * `adminsOnly` items for operators.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('adminShell');
  const session = useDemoQuery(getSession, []);
  const isAdmin = session.status === 'success' && session.data.persona?.role === 'admin';
  const items: NavItem[] = ADMIN_NAV.filter((entry) => !entry.adminsOnly || isAdmin).map(
    ({ key, groupKey, adminsOnly: _adminsOnly, ...item }) => ({
      ...item,
      label: t(`nav.${key}`),
      group: t(`groups.${groupKey}`),
    }),
  );

  // Full-page Inbox hides main admin navigation; DemoToolbar (in root layout) and "Return to
  // dashboard" inside Inbox remain visible, using full-bleed viewport sizing like AppShell.
  if (pathname === '/admin/inbox') {
    return (
      <main className="flex min-h-[calc(100dvh-var(--demo-toolbar-h,0px))] w-full flex-col lg:h-[calc(100dvh-var(--demo-toolbar-h,0px))] lg:overflow-hidden">
        {children}
      </main>
    );
  }

  return (
    <AppShell
      width="admin"
      homeHref="/admin"
      wordmark={t('wordmark')}
      navLabel={t('navLabel')}
      menuTitle={t('menuTitle')}
      menuDescription={t('menuDescription')}
      openMenu={t('openMenu')}
      items={items}
      fullBleedPaths={['/admin/inbox']}
    >
      {children}
    </AppShell>
  );
}
