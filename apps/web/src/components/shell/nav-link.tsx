'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/** One navigation item of a shell, already translated. */
export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Current only on exactly this path (a home such as `/app`), not on the pages below it. */
  exact?: boolean;
};

/** `/app/campaigns` stays current on `/app/campaigns/[id]`; a home only on itself. */
export function isCurrentPath(pathname: string, { href, exact }: Pick<NavItem, 'href' | 'exact'>) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

const LAYOUTS = {
  // The client area's inline navigation (from `md` up): an underline marks the current page.
  tab: 'border-b-2 px-3 py-2',
  // The admin sidebar and the navigation Sheets: a bar on the left marks the current page.
  list: 'rounded-r-md border-l-2 px-3 py-2 hover:bg-accent aria-[current=page]:bg-accent',
} as const;

/**
 * A shell's navigation link. The current page has `aria-current="page"`, an amber indicator
 * (design system: amber marks the selected navigation item) and stronger text; the text itself
 * stays on a neutral token pair, because amber text on the light background fails contrast.
 */
export function NavLink({
  item,
  layout,
  onNavigate,
}: {
  item: NavItem;
  layout: keyof typeof LAYOUTS;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { href, label, icon: Icon } = item;

  return (
    <Link
      href={href}
      // Left out (not "false") elsewhere, so only the current page is announced.
      aria-current={isCurrentPath(pathname, item) ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        'flex items-center gap-2 border-transparent text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground',
        LAYOUTS[layout],
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </Link>
  );
}
