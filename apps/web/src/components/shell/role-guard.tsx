'use client';

import type { Persona } from '@alias/contracts';
import { ShieldAlert } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { SIGN_IN_PATH } from '@/lib/persona-home';
import { isSessionNavigationPending } from '@/lib/session-navigation';

type RoleGuardProps = {
  /** The roles that may see `children`. */
  allow: readonly Persona['role'][];
  /**
   * What someone else gets: `sign-in` sends them to `/sign-in` (a shell: signed out, or the wrong
   * kind of user); `admins-only` shows "This page is for admins" (an operator on `/admin/staff`,
   * who *is* signed in to the right area, Q2).
   */
  whenDenied: 'sign-in' | 'admins-only';
  /** Wrap the guard's own states in `<main>`, for a guard that sits outside the shell. */
  standalone?: boolean;
  children: ReactNode;
};

/**
 * Client-side access guard: the session lives in the browser, so the server can't check it.
 *
 * The session query is `loading` on the server and during hydration, so the guard first renders
 * `LoadingState` and never flashes the wrong screen. It keeps showing it while it redirects, and
 * while "View as" is moving to another page (see `src/lib/session-navigation.ts`).
 *
 * This is a demo convenience, not security: the data layer enforces the same rules on every read.
 */
export function RoleGuard({ allow, whenDenied, standalone = false, children }: RoleGuardProps) {
  const t = useTranslations('access');
  const router = useRouter();
  const pathname = usePathname();
  const session = useDemoQuery(getSession, []);

  const role = session.status === 'success' ? (session.data.persona?.role ?? null) : null;
  const isAllowed = role !== null && allow.includes(role);
  const isLeaving = isSessionNavigationPending(pathname);
  const shouldRedirect =
    session.status === 'success' && !isAllowed && !isLeaving && whenDenied === 'sign-in';

  useEffect(() => {
    if (shouldRedirect) router.replace(SIGN_IN_PATH);
  }, [shouldRedirect, router]);

  if (session.status === 'success' && isAllowed) return children;

  let state: ReactNode;
  if (session.status === 'error') {
    state = <ErrorState message={t('loadError')} onRetry={session.retry} />;
  } else if (session.status === 'loading' || shouldRedirect || isLeaving) {
    state = <LoadingState label={t('checking')} />;
  } else {
    state = (
      <EmptyState
        icon={ShieldAlert}
        title={t('adminsOnlyTitle')}
        description={t('adminsOnlyDescription')}
      />
    );
  }

  if (!standalone) return state;
  return <main className="mx-auto w-full max-w-5xl px-4 py-8">{state}</main>;
}
