import { getTranslations } from 'next-intl/server';
import { ThemeToggle } from '@/components/theme-toggle';

/** The minimal header on every page for now: the text wordmark (no logo yet) and the theme toggle. */
export async function SiteHeader() {
  const t = await getTranslations('siteHeader');

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <span className="font-semibold tracking-tight">{t('wordmark')}</span>
        <ThemeToggle />
      </div>
    </header>
  );
}
