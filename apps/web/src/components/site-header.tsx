import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ThemeToggle } from '@/components/theme-toggle';
import { buttonVariants } from '@/components/ui/button-variants';

/**
 * The slim header of the public pages, `/design` and the 404 page: the text wordmark (no logo yet)
 * linking home, the theme toggle and a **Sign in** link. The client area and the admin panel have
 * their own headers, with the theme toggle in their navigation.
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
          <ThemeToggle />
          <Link href="/sign-in" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            {t('signIn')}
          </Link>
        </div>
      </div>
    </header>
  );
}
