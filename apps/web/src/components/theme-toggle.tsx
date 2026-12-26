'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useId, useSyncExternalStore } from 'react';

const THEME_OPTIONS = [
  { value: 'light', Icon: Sun },
  { value: 'dark', Icon: Moon },
  { value: 'system', Icon: Monitor },
] as const;

/** `false` while rendering on the server and during hydration, `true` once mounted in the browser. */
function useIsMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/**
 * Light / Dark / System as a radio group. Native radios give keyboard use (Tab into the group,
 * arrow keys to choose) and announce the checked option without extra ARIA. Below the `sm`
 * breakpoint, and always when `compact`, only the icons show; the labels stay available to screen readers.
 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('themeToggle');
  const { theme, setTheme } = useTheme();
  // The saved theme is only known in the browser. Until then no option is checked, so the server
  // HTML and the first client render match (no hydration mismatch).
  const isMounted = useIsMounted();
  // A unique group name, so a second toggle on the page (the mobile menu) is its own group.
  const groupName = useId();

  return (
    <fieldset className="inline-flex items-center gap-0.5 rounded-lg border border-input p-0.5">
      <legend className="sr-only">{t('legend')}</legend>
      {THEME_OPTIONS.map(({ value, Icon }) => (
        <label
          key={value}
          // The checked option gets an `input`-coloured border (3:1 or more on the background,
          // tested in contrast.test.ts), so the selection does not rely on a faint fill alone.
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-2 text-sm text-muted-foreground transition-colors hover:text-foreground has-checked:border-input has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
        >
          <input
            type="radio"
            name={groupName}
            value={value}
            checked={isMounted && theme === value}
            onChange={() => setTheme(value)}
            className="sr-only"
          />
          <Icon aria-hidden="true" className="size-4" />
          <span className={compact ? 'sr-only' : 'sr-only sm:not-sr-only'}>{t(value)}</span>
        </label>
      ))}
    </fieldset>
  );
}
