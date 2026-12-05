import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DesignSystemLink } from '@/components/design-system-link';
import { ThemeToggle } from '@/components/theme-toggle';

/**
 * The header on every page for now: the text wordmark (no logo yet) linking home, the link to the
 * internal style guide, and the theme toggle. Skeleton A turns the right-hand group into the demo
 * toolbar; `DesignSystemLink` moves there as is.
 */
export async function SiteHeader() {
  const t = await getTranslations('siteHeader');

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <Link href="/" className="rounded-sm font-semibold tracking-tight">
          {t('wordmark')}
        </Link>
        <div className="flex items-center gap-2">
          <DesignSystemLink />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
