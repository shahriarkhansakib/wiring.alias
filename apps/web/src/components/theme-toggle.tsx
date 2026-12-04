'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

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
 * breakpoint only the icons show; the labels stay available to screen readers.
 */
export function ThemeToggle() {
  const t = useTranslations('themeToggle');
  const { theme, setTheme } = useTheme();
  // The saved theme is only known in the browser. Until then no option is checked, so the server
  // HTML and the first client render match (no hydration mismatch).
  const isMounted = useIsMounted();

  return (
    <fieldset className="inline-flex items-center gap-0.5 rounded-lg border border-input p-0.5">
      <legend className="sr-only">{t('legend')}</legend>
      {THEME_OPTIONS.map(({ value, Icon }) => (
        <label
          key={value}
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
        >
          <input
            type="radio"
            name="theme"
            value={value}
            checked={isMounted && theme === value}
            onChange={() => setTheme(value)}
            className="sr-only"
          />
          <Icon aria-hidden="true" className="size-4" />
          <span className="sr-only sm:not-sr-only">{t(value)}</span>
        </label>
      ))}
    </fieldset>
  );
}
