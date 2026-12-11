'use client';

import { Check, type LucideIcon } from 'lucide-react';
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
  /** Additional route prefixes that mark this item as current (e.g. Campaign in the client top bar). */
  matchPrefixes?: readonly string[];
  /** Nested links shown as a group in the mobile `NavSheet`; ignored by inline top tabs. */
  children?: readonly NavItem[];
  /** Optional status cue: an amber dot when action is needed, or a subtle check when complete. */
  indicator?: 'attention' | 'complete' | 'waiting';
  /** Optional sidebar section label (e.g., "Navigation", "Marketing"). */
  group?: string;
};

/** `/app/campaigns` stays current on `/app/campaigns/[id]`; a home only on itself. */
export function isCurrentPath(
  pathname: string,
  { href, exact, matchPrefixes }: Pick<NavItem, 'href' | 'exact' | 'matchPrefixes'>,
) {
  const matches = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  if (matchPrefixes?.length) return matchPrefixes.some(matches);
  return exact ? pathname === href : matches(href);
}

const LAYOUTS = {
  // Both shells' inline navigation (from `md` up): an underline marks the current page.
  tab: 'border-b-2 px-3 py-2',
  // The mobile navigation Sheets: a bar on the left marks the current page.
  list: 'rounded-r-md border-l-2 px-3 py-2 hover:bg-accent aria-[current=page]:bg-accent',
  // Section navigation (Campaign): an underline strip below `md`, a left-barred list from `md` up.
  section:
    'border-b-2 px-3 py-2 md:rounded-r-md md:border-b-0 md:border-l-2 md:py-2 md:hover:bg-accent md:aria-[current=page]:bg-accent',
} as const;

/**
 * A shell's navigation link. The current page has `aria-current="page"`, an amber indicator
 * (design system: amber marks the selected navigation item) and stronger text; the text itself
 * stays on a neutral token pair, because amber text on the light background fails contrast.
 */
export function NavLink({
  item,
  layout,
  collapsed = false,
  onNavigate,
}: {
  item: NavItem;
  layout: keyof typeof LAYOUTS;
  /** Icon-only rail mode for a collapsed desktop sidebar. */
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { href, label, icon: Icon, indicator } = item;

  return (
    <Link
      href={href}
      // Left out (not "false") elsewhere, so only the current page is announced.
      aria-current={isCurrentPath(pathname, item) ? 'page' : undefined}
      title={collapsed ? label : undefined}
      onClick={onNavigate}
      className={cn(
        'flex items-center gap-2 border-transparent text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground',
        LAYOUTS[layout],
        collapsed && 'justify-center px-2',
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className={collapsed ? 'sr-only' : 'flex-1'}>{label}</span>
      {!collapsed && indicator === 'attention' ? (
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
      ) : null}
      {!collapsed && indicator === 'complete' && layout !== 'tab' ? (
        <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      ) : null}
    </Link>
  );
}
