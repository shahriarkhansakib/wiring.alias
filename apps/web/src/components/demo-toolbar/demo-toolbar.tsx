'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { DesignSystemLink } from '@/components/design-system-link';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { endSessionNavigation } from '@/lib/session-navigation';
import { cn } from '@/lib/utils';
import { ResetDemoControl } from './reset-demo-control';
import { SkipToResultsControl } from './skip-to-results-control';

/** Remembered per browser; only a convenience, so a storage failure just means "expanded". */
const COLLAPSED_KEY = 'alias-demo:toolbar-collapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, String(collapsed));
  } catch {
    // Storage blocked: the toolbar still collapses, it just won't be remembered.
  }
}

/**
 * The demo controls act on fake data in the browser, so they exist only under `pnpm dev`. Next.js
 * replaces `NODE_ENV` at build time: production and preview builds keep only the theme toggle.
 */
const areDemoToolsEnabled = () => process.env.NODE_ENV === 'development';

/**
 * The demo toolbar (D10), on every page: a tool for the team, not part of the product, so it is
 * muted and labelled **Demo**. It sits in the normal flow at the top of the page, so it pushes the
 * page down and never covers it. Collapsing hides everything but the label and the toggle.
 *
 * It renders expanded on the server and reads the saved state after mounting: the server can't
 * read `localStorage`, and rendering it differently would be a hydration mismatch. A collapsed
 * toolbar therefore shows expanded for a moment after a reload.
 *
 * Outside development it is a plain strip with the theme toggle: no **Demo** label, no demo
 * controls, nothing to collapse.
 */
export function DemoToolbar() {
  const t = useTranslations('demoToolbar');
  const labelId = useId();
  const controlsId = useId();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setCollapsed(readCollapsed());
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const syncHeight = () => {
      const height = Math.round(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--demo-toolbar-h', `${height}px`);
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--demo-toolbar-h');
    };
  }, []);

  // A "View as" move is over once the path changes (this toolbar stays mounted on every page).
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on purpose when the path changes.
  useEffect(() => {
    endSessionNavigation();
  }, [pathname]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    saveCollapsed(next);
  }

  if (!areDemoToolsEnabled()) {
    return (
      <section
        ref={sectionRef}
        aria-label={t('themeRegion')}
        className="flex justify-end border-b border-border bg-muted px-4 py-1.5 text-xs text-muted-foreground"
      >
        <ThemeToggle />
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby={labelId}
      className="border-b border-dashed border-border bg-muted text-xs text-muted-foreground"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-1.5">
        <span id={labelId} className="order-1 font-medium tracking-wide uppercase">
          {t('label')}
        </span>
        <div
          id={controlsId}
          className={cn(
            'order-3 basis-full flex-wrap items-center gap-x-4 gap-y-2 xl:order-2 xl:basis-auto',
            collapsed ? 'hidden' : 'flex',
          )}
        >
          <ResetDemoControl />
          <SkipToResultsControl />
          <DesignSystemLink />
          <ThemeToggle />
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="order-2 ml-auto xl:order-3"
          aria-expanded={!collapsed}
          aria-controls={controlsId}
          onClick={toggleCollapsed}
        >
          {collapsed ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
          {collapsed ? t('show') : t('hide')}
        </Button>
      </div>
    </section>
  );
}
