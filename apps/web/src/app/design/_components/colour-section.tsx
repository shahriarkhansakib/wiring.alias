'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { DesignSection } from './design-section';

/** Every colour token in src/styles/tokens.css, in the order the file declares them. */
const COLOUR_TOKENS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
  'success',
  'success-foreground',
  'warning',
  'warning-foreground',
  'info',
  'info-foreground',
  'link',
  'ring',
  'border',
  'input',
] as const;

/**
 * Reads each token's value for the theme on screen. It reads again whenever the class on <html>
 * changes, because next-themes applies `.dark` in its own effect, after this component's effects.
 */
function useTokenValues(): Record<string, string> {
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const root = document.documentElement;
    const read = () => {
      const styles = getComputedStyle(root);
      setValues(
        Object.fromEntries(
          COLOUR_TOKENS.map((name) => [name, styles.getPropertyValue(`--${name}`).trim()]),
        ),
      );
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return values;
}

export function ColourSection() {
  const t = useTranslations('design.colours');
  const values = useTokenValues();

  return (
    <DesignSection id="colours" title={t('title')} howToUse={t('howToUse')}>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {COLOUR_TOKENS.map((name) => (
          <li key={name} className="flex items-center gap-3 rounded-lg border border-border p-2">
            <span
              aria-hidden="true"
              className="size-10 shrink-0 rounded-md border border-border"
              style={{ background: `var(--${name})` }}
            />
            <span className="flex min-w-0 flex-col">
              <code className="font-mono text-sm">--{name}</code>
              <span
                data-testid={`token-value-${name}`}
                className="truncate font-mono text-xs text-muted-foreground"
              >
                {values[name] ?? ''}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </DesignSection>
  );
}
