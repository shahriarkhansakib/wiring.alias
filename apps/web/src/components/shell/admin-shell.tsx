'use client';

import {
  Building2,
  Clapperboard,
  Inbox,
  LayoutDashboard,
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

type AdminNavEntry = Omit<NavItem, 'label'> & {
  key: 'dashboard' | 'inbox' | 'clients' | 'planner' | 'studio' | 'publishing' | 'staff';
  /** Hidden from operators (Q2). */
  adminsOnly?: boolean;
};

/** The admin panel's sections, in the order of the map's navigation diagram. */
const ADMIN_NAV: AdminNavEntry[] = [
  { href: '/admin', key: 'dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/inbox', key: 'inbox', icon: Inbox },
  { href: '/admin/clients', key: 'clients', icon: Building2 },
  { href: '/admin/planner', key: 'planner', icon: PiggyBank },
  { href: '/admin/studio', key: 'studio', icon: Clapperboard },
  { href: '/admin/publishing', key: 'publishing', icon: Send },
  { href: '/admin/staff', key: 'staff', icon: UsersRound, adminsOnly: true },
];

/**
 * The admin panel's frame: `AppShell` at `admin` width (`max-w-6xl`), without the workspace
 * switcher, showing inline tabs from `md` up (scrollable sideways on tablets) and filtering out
 * `adminsOnly` items for operators.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('adminShell');
  const session = useDemoQuery(getSession, []);
  const isAdmin = session.status === 'success' && session.data.persona?.role === 'admin';
  const items: NavItem[] = ADMIN_NAV.filter((entry) => !entry.adminsOnly || isAdmin).map(
    ({ key, adminsOnly: _adminsOnly, ...item }) => ({ ...item, label: t(`nav.${key}`) }),
  );

  // Full-page Inbox hides main admin navigation; DemoToolbar (in root layout) and "Return to
  // dashboard" inside Inbox remain visible.
  if (pathname === '/admin/inbox') {
    return <main className="mx-auto w-full max-w-6xl px-4 py-6">{children}</main>;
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
    >
      {children}
    </AppShell>
  );
}
