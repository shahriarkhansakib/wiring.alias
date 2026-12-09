'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { type NavItem, NavLink } from './nav-link';
import { NavSheet } from './nav-sheet';
import { PersonaMenu } from './persona-menu';

const WIDTHS = {
  client: 'max-w-5xl',
  admin: 'max-w-6xl',
} as const;

export type AppShellProps = {
  /** Container width: `client` (`max-w-5xl`) or `admin` (`max-w-6xl`). */
  width: keyof typeof WIDTHS;
  homeHref: string;
  wordmark: string;
  navLabel: string;
  menuTitle: string;
  menuDescription: string;
  openMenu: string;
  items: NavItem[];
  /** Optional control placed next to the wordmark (e.g. `WorkspaceSwitcher` for clients). */
  headerSlot?: ReactNode;
  children: ReactNode;
};

/**
 * Shared frame for the client and admin areas: a top bar with the wordmark, optional header
 * controls and persona menu, inline tab navigation from `md` up (`overflow-x-auto` on narrow
 * tablets), and a `Sheet` below `md`.
 */
export function AppShell({
  width,
  homeHref,
  wordmark,
  navLabel,
  menuTitle,
  menuDescription,
  openMenu,
  items,
  headerSlot,
  children,
}: AppShellProps) {
  const maxWidth = WIDTHS[width];

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className={cn('mx-auto flex h-14 items-center gap-2 px-4', maxWidth)}>
          <NavSheet
            items={items}
            title={menuTitle}
            description={menuDescription}
            openLabel={openMenu}
            navLabel={navLabel}
            className="-ml-2 md:hidden"
          />
          <Link href={homeHref} className="rounded-sm font-semibold tracking-tight">
            {wordmark}
          </Link>
          {headerSlot ? (
            <span aria-hidden="true" className="text-muted-foreground/50 select-none">
              /
            </span>
          ) : null}
          <div className="flex min-w-0 flex-1 items-center">{headerSlot}</div>
          <PersonaMenu />
        </div>
        <nav aria-label={navLabel} className={cn('mx-auto hidden px-2 md:block', maxWidth)}>
          <ul className="flex overflow-x-auto">
            {items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} layout="tab" />
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className={cn('mx-auto w-full px-4 py-8', maxWidth)}>{children}</main>
    </>
  );
}
