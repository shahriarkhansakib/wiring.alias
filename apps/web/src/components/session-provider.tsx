'use client';

import { type AccessContextResponse, AccessContextResponseSchema } from '@alias/contracts';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authClient } from '@/lib/auth-client';
import { syncDemoSessionForPrincipal } from '@/lib/data/session';

type SessionActions = {
  refresh: () => Promise<AccessContextResponse | null>;
  signOut: () => Promise<void>;
  retry: () => void;
};

export type SessionContextValue = SessionActions &
  (
    | { status: 'loading' | 'unauthenticated' | 'error'; access: null }
    | { status: 'authenticated'; access: AccessContextResponse }
  );

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Asks Better Auth first (`/api/auth/get-session` answers 200 with `null` when signed out), so a
 * signed-out visitor never makes a 401 request that the browser would log as a console error.
 * The demo store is only synced for a signed-in user; a signed-out visitor keeps whatever demo
 * session the still-mocked screens (the intake, `/design/demo-data`) set. `signOut` clears it.
 */
async function fetchAccessContext(): Promise<AccessContextResponse | null> {
  const { data: authSession } = await authClient.getSession();
  if (!authSession) return null;
  const response = await fetch('/api/v1/access-context', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (response.status === 401) return null;
  if (!response.ok) {
    throw new Error(`Failed to load session (${response.status})`);
  }
  const payload: unknown = await response.json();
  const access = AccessContextResponseSchema.parse(payload);
  await syncDemoSessionForPrincipal(access.principalType, access.platformRoleKey);
  return access;
}

/**
 * Provides the authenticated user's real session and access context from `/api/v1/access-context`.
 * Starts in `loading` on the server and during hydration so protected shells never flash.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<
    | { status: 'loading' | 'unauthenticated' | 'error'; access: null }
    | { status: 'authenticated'; access: AccessContextResponse }
  >({ status: 'loading', access: null });
  const [attempt, setAttempt] = useState(0);

  const refresh = useCallback(async (): Promise<AccessContextResponse | null> => {
    try {
      const next = await fetchAccessContext();
      setState(
        next
          ? { status: 'authenticated', access: next }
          : { status: 'unauthenticated', access: null },
      );
      return next;
    } catch {
      setState({ status: 'error', access: null });
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await authClient.signOut();
    if (error) {
      throw new Error(error.message ?? 'Sign out failed');
    }
    await syncDemoSessionForPrincipal(null);
    setState({ status: 'unauthenticated', access: null });
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading', access: null });
    setAttempt((count) => count + 1);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` triggers manual retries.
  useEffect(() => {
    let active = true;
    fetchAccessContext()
      .then((next) => {
        if (!active) return;
        setState(
          next
            ? { status: 'authenticated', access: next }
            : { status: 'unauthenticated', access: null },
        );
      })
      .catch(() => {
        if (!active) return;
        setState({ status: 'error', access: null });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const value = useMemo<SessionContextValue>(
    () => ({ ...state, refresh, signOut, retry }),
    [state, refresh, signOut, retry],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Reads the current real session state from `SessionProvider`. */
export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
}
