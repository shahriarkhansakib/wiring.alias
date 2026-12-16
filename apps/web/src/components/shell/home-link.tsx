'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSession } from '@/components/session-provider';
import { buttonVariants } from '@/components/ui/button-variants';
import { homeForPrincipal } from '@/lib/persona-home';

/**
 * "Go home" on the 404 page: `/app` for a client, `/admin` for staff, `/` when signed out. The
 * session is only known in the browser, so the server (and the first render) link to `/`.
 */
export function HomeLink() {
  const t = useTranslations('notFound');
  const session = useSession();
  const principalType = session.status === 'authenticated' ? session.access.principalType : null;

  return (
    <Link href={homeForPrincipal(principalType)} className={buttonVariants()}>
      {t('goHome')}
    </Link>
  );
}
