'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button-variants';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { homeFor } from '@/lib/persona-home';

/**
 * "Go home" on the 404 page: `/app` for a client, `/admin` for staff, `/` when signed out. The
 * session is only known in the browser, so the server (and the first render) link to `/`.
 */
export function HomeLink() {
  const t = useTranslations('notFound');
  const session = useDemoQuery(getSession, []);
  const role = session.status === 'success' ? (session.data.persona?.role ?? null) : null;

  return (
    <Link href={homeFor(role)} className={buttonVariants()}>
      {t('goHome')}
    </Link>
  );
}
