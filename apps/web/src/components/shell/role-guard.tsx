'use client';

import type { Persona } from '@alias/contracts';
import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
import { buttonVariants } from '@/components/ui/button-variants';
import { homeForPrincipal, roleFromAccess, SIGN_IN_PATH } from '@/lib/persona-home';
import { MfaSetupGate } from './mfa-setup-gate';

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
 * This is a UI convenience, not security. The data layer enforces the same rules on every read
 * only for the mock data layer until B2.2 moves organisation and resource access checks to the
 * server; until then, client-side guards are the only protection for screens reading mock data
 * (real B1 API endpoints enforce authentication and platform authorization on the server).
 */
export function RoleGuard({ allow, whenDenied, standalone = false, children }: RoleGuardProps) {
  const t = useTranslations('access');
  const router = useRouter();
  const session = useSession();

  const role = session.status === 'authenticated' ? roleFromAccess(session.access) : null;
  const isAllowed = role !== null && allow.includes(role);
  const shouldRedirect = session.status === 'unauthenticated';

  useEffect(() => {
    if (shouldRedirect) router.replace(SIGN_IN_PATH);
  }, [shouldRedirect, router]);

  if (session.status === 'authenticated' && isAllowed) {
    if (
      whenDenied === 'sign-in' &&
      session.access.principalType === 'admin' &&
      session.access.mfaRequired
    ) {
      const gate = <MfaSetupGate />;
      if (!standalone) return gate;
      return <main className="mx-auto w-full max-w-5xl px-4 py-8">{gate}</main>;
    }
    return children;
  }

  let state: ReactNode;
  if (session.status === 'error') {
    state = <ErrorState message={t('loadError')} onRetry={session.retry} />;
  } else if (session.status === 'loading' || shouldRedirect) {
    state = <LoadingState label={t('checking')} />;
  } else if (whenDenied === 'admins-only') {
    state = (
      <EmptyState
        icon={ShieldAlert}
        title={t('adminsOnlyTitle')}
        description={t('adminsOnlyDescription')}
      />
    );
  } else {
    const homeHref = homeForPrincipal(session.access?.principalType ?? null);
    state = (
      <EmptyState
        icon={ShieldAlert}
        title={t('wrongAreaTitle')}
        description={t('wrongAreaDescription')}
        action={
          <Link href={homeHref} className={buttonVariants()}>
            {t('goToYourHome')}
          </Link>
        }
      />
    );
  }

  if (!standalone) return state;
  return <main className="mx-auto w-full max-w-5xl px-4 py-8">{state}</main>;
}
