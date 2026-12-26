'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  type KeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { type NavItem, NavLink } from './nav-link';
import { NavSheet } from './nav-sheet';
import { PersonaMenu } from './persona-menu';

const WIDTHS = {
  client: 'max-w-5xl',
  admin: 'max-w-6xl',
} as const;

const SIDEBAR_STORAGE_KEY = 'alias:sidebar-width';
const DEFAULT_SIDEBAR_WIDTH = 224;
const MIN_SIDEBAR_WIDTH = 180;
const MAX_SIDEBAR_WIDTH = 360;
const COLLAPSE_SNAP_WIDTH = 110;
const KEYBOARD_STEP = 16;

function clampSidebarWidth(value: number): number {
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(value)));
}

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
  /** Routes that own the full viewport canvas with no outer `<main>` padding or max-width. */
  fullBleedPaths?: string[];
  children: ReactNode;
};

/**
 * Shared frame for the client and admin areas: a collapsible left sidebar on desktop (`md+`) with
 * the wordmark, optional workspace switcher, vertical navigation, the theme toggle and a pinned persona menu, plus a
 * compact mobile header with `NavSheet` below `md`.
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
  fullBleedPaths,
  children,
}: AppShellProps) {
  const maxWidth = WIDTHS[width];
  const pathname = usePathname();
  const fullBleed = Boolean(
    fullBleedPaths?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  );
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [resizing, setResizing] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed)) setSidebarWidth(clampSidebarWidth(parsed));
      }
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, []);

  function persistWidth(next: number) {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage failures.
    }
  }

  function handleResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    setResizing(true);

    const startX = event.clientX;
    const startWidth = collapsed
      ? MIN_SIDEBAR_WIDTH
      : (asideRef.current?.getBoundingClientRect().width ?? sidebarWidth);
    let latestWidth = startWidth;
    let snappedCollapsed = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const raw = startWidth + (moveEvent.clientX - startX);
      if (raw < COLLAPSE_SNAP_WIDTH) {
        snappedCollapsed = true;
        setCollapsed(true);
        return;
      }
      snappedCollapsed = false;
      setCollapsed(false);
      latestWidth = clampSidebarWidth(raw);
      setSidebarWidth(latestWidth);
    };

    const handleUp = () => {
      setResizing(false);
      if (!snappedCollapsed) persistWidth(latestWidth);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  }

  function handleResizeKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (collapsed) {
        setCollapsed(false);
        return;
      }
      const next = clampSidebarWidth(sidebarWidth + KEYBOARD_STEP);
      setSidebarWidth(next);
      persistWidth(next);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (collapsed) return;
      const next = clampSidebarWidth(sidebarWidth - KEYBOARD_STEP);
      setSidebarWidth(next);
      persistWidth(next);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setCollapsed(false);
      setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
      persistWidth(DEFAULT_SIDEBAR_WIDTH);
    }
  }

  return (
    <div
      className={cn(
        'flex min-h-dvh flex-col md:h-dvh md:flex-row md:overflow-hidden',
        resizing && 'select-none',
      )}
    >
      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden">
        <div className="mx-auto flex h-14 items-center gap-2 px-4">
          <NavSheet
            items={items}
            title={menuTitle}
            description={menuDescription}
            openLabel={openMenu}
            navLabel={navLabel}
            className="-ml-2"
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
      </header>

      {/* Desktop persistent left sidebar */}
      <aside
        ref={asideRef}
        style={collapsed ? undefined : { width: `${sidebarWidth}px` }}
        className={cn(
          'relative hidden md:flex md:h-full md:shrink-0 md:flex-col md:border-r md:border-border md:bg-card/40',
          !resizing && 'md:transition-[width]',
          collapsed && 'md:w-16',
        )}
      >
        <div
          className={cn(
            'flex h-14 items-center border-b border-border px-3',
            collapsed ? 'justify-center' : 'justify-between gap-2',
          )}
        >
          {!collapsed ? (
            <Link href={homeHref} className="rounded-sm px-1 font-semibold tracking-tight">
              {wordmark}
            </Link>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={collapsed ? openMenu : menuTitle}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((prev) => !prev)}
            className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-4" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-4" />
            )}
          </Button>
        </div>

        {!collapsed && headerSlot ? (
          <div className="border-b border-border px-2 py-2">{headerSlot}</div>
        ) : null}

        <nav aria-label={navLabel} className="scrollbar-subtle flex-1 overflow-y-auto px-2 py-3">
          <ul className="flex flex-col gap-0.5">
            {items.map((item, index) => {
              const prevGroup = index > 0 ? items[index - 1]?.group : undefined;
              const showGroup = Boolean(item.group) && item.group !== prevGroup;
              return (
                <li key={item.href}>
                  {showGroup ? (
                    collapsed ? (
                      index > 0 ? (
                        <div aria-hidden="true" className="mx-2 my-2 h-px bg-border" />
                      ) : null
                    ) : (
                      <p
                        aria-hidden="true"
                        className={cn(
                          'px-3 pb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase',
                          index > 0 && 'pt-4',
                        )}
                      >
                        {item.group}
                      </p>
                    )
                  ) : null}
                  <NavLink item={item} layout="list" collapsed={collapsed} />
                </li>
              );
            })}
          </ul>
        </nav>

        <div
          className={cn(
            'flex flex-col gap-2 border-t border-border',
            collapsed ? 'items-center p-3' : 'p-2',
          )}
        >
          {collapsed ? null : (
            <div>
              <ThemeToggle compact />
            </div>
          )}
          <PersonaMenu showLabel={!collapsed} />
        </div>

        {/* Drag handle for resizing the sidebar (WAI-ARIA Window Splitter pattern) */}
        {/* biome-ignore lint/a11y/useSemanticElements: focusable vertical window splitter uses role="separator" */}
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={menuTitle}
          aria-valuemin={MIN_SIDEBAR_WIDTH}
          aria-valuemax={MAX_SIDEBAR_WIDTH}
          aria-valuenow={collapsed ? MIN_SIDEBAR_WIDTH : sidebarWidth}
          onPointerDown={handleResizeStart}
          onKeyDown={handleResizeKeyDown}
          onDoubleClick={() => {
            setCollapsed(false);
            setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
            persistWidth(DEFAULT_SIDEBAR_WIDTH);
          }}
          className={cn(
            'absolute top-0 right-0 bottom-0 z-10 w-1.5 translate-x-1/2 cursor-col-resize transition-colors hover:bg-primary/40 focus-visible:bg-primary/60 focus-visible:outline-0',
            resizing && 'bg-primary/60',
          )}
        />
      </aside>

      <div
        className={cn(
          'scrollbar-subtle min-w-0 flex-1 md:overflow-y-auto',
          fullBleed && 'lg:overflow-hidden',
        )}
      >
        <main
          className={
            fullBleed
              ? 'flex min-h-full w-full flex-col lg:h-full'
              : cn('mx-auto w-full px-4 py-8 sm:px-6', maxWidth)
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
