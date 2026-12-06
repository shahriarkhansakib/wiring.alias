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
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { type NavItem, NavLink } from './nav-link';
import { NavSheet } from './nav-sheet';
import { PersonaMenu } from './persona-menu';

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
 * The admin panel's frame (desktop-first): a sidebar from `lg` up, in a `Sheet` below it, and a
 * header with the persona menu.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations('adminShell');
  const session = useDemoQuery(getSession, []);
  const isAdmin = session.status === 'success' && session.data.persona?.role === 'admin';
  const items: NavItem[] = ADMIN_NAV.filter((entry) => !entry.adminsOnly || isAdmin).map(
    ({ key, adminsOnly: _adminsOnly, ...item }) => ({ ...item, label: t(`nav.${key}`) }),
  );

  const wordmark = (
    <Link href="/admin" className="rounded-sm font-semibold tracking-tight">
      {t('wordmark')}
    </Link>
  );

  return (
    <div className="flex">
      <aside className="hidden w-60 shrink-0 flex-col gap-4 border-r border-border px-3 py-4 lg:flex">
        <div className="flex h-6 items-center px-3">{wordmark}</div>
        <nav aria-label={t('navLabel')}>
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} layout="list" />
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b border-border px-4 lg:px-8">
          <NavSheet
            items={items}
            title={t('menuTitle')}
            description={t('menuDescription')}
            openLabel={t('openMenu')}
            navLabel={t('navLabel')}
            className="-ml-2 lg:hidden"
          />
          <div className="lg:hidden">{wordmark}</div>
          <div className="ml-auto">
            <PersonaMenu />
          </div>
        </header>
        <main className="w-full max-w-6xl px-4 py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
