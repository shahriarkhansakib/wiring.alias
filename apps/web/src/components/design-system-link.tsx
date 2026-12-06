'use client';

import { Palette } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';

const DESIGN_SYSTEM_PATH = '/design';

/**
 * The demo toolbar's link to the internal style guide at `/design`, for the team. A client component only
 * because `aria-current` needs the current path (`usePathname`), which server components can't
 * read. It still renders a real `<a href>` on the server, so it works before JavaScript loads.
 * Below the `sm` breakpoint only the icon shows; the label stays available to screen readers.
 */
export function DesignSystemLink() {
  const t = useTranslations('demoToolbar');
  const isCurrentPage = usePathname() === DESIGN_SYSTEM_PATH;

  return (
    <Link
      href={DESIGN_SYSTEM_PATH}
      // Left out (not "false") on other pages, so only the current page is announced.
      aria-current={isCurrentPage ? 'page' : undefined}
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'sm' }),
        // The current page gets the neutral hover surface, so it shows without relying on ARIA.
        'aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground',
      )}
    >
      <Palette aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{t('designSystem')}</span>
    </Link>
  );
}
