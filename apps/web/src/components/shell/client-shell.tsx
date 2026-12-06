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
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { type NavItem, NavLink } from './nav-link';
import { NavSheet } from './nav-sheet';
import { PersonaMenu } from './persona-menu';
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
 * The client area's frame (mobile-first): a header with the wordmark, the workspace switcher and
 * the persona menu, and the navigation inline from `md` up, in a `Sheet` below it.
 */
export function ClientShell({ children }: { children: ReactNode }) {
  const t = useTranslations('clientShell');
  const items: NavItem[] = CLIENT_NAV.map(({ key, ...item }) => ({
    ...item,
    label: t(`nav.${key}`),
  }));

  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
          <NavSheet
            items={items}
            title={t('menuTitle')}
            description={t('menuDescription')}
            openLabel={t('openMenu')}
            navLabel={t('navLabel')}
            className="-ml-2 md:hidden"
          />
          <Link href="/app" className="rounded-sm font-semibold tracking-tight">
            {t('wordmark')}
          </Link>
          <div className="flex min-w-0 flex-1 items-center">
            <WorkspaceSwitcher />
          </div>
          <PersonaMenu />
        </div>
        <nav aria-label={t('navLabel')} className="mx-auto hidden max-w-5xl px-2 md:block">
          <ul className="flex overflow-x-auto">
            {items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} layout="tab" />
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-8">{children}</main>
    </>
  );
}
