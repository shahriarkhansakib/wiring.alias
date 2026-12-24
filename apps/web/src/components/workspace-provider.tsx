'use client';

import { MAX_ORGANISATIONS_PER_USER, type Organisation } from '@alias/contracts';
import { useSearchParams } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useSession } from '@/components/session-provider';
import {
  createOrganisation,
  fetchOrganisations,
  readStoredOrganisationId,
  renameOrganisation,
  resolveSelectedOrganisationId,
  writeStoredOrganisationId,
} from '@/lib/organisations-api';
import { hasPendingPublicIntake, persistPendingPublicIntake } from '@/lib/public-intake';

export type WorkspaceStatus = 'loading' | 'ready' | 'error';

export type WorkspaceContextValue = {
  status: WorkspaceStatus;
  organisations: Organisation[];
  selectedOrganisationId: string | null;
  selectedOrganisation: Organisation | null;
  /** True when the URL requested `?org=<id>` that does not belong to the signed-in user. */
  invalidRequestedOrganisation: boolean;
  canCreateMore: boolean;
  maxOrganisations: number;
  selectOrganisation: (organisationId: string) => void;
  createWorkspace: (name: string) => Promise<Organisation>;
  renameWorkspace: (organisationId: string, name: string) => Promise<Organisation>;
  retry: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function WorkspaceProviderInner({ children }: { children: ReactNode }) {
  const session = useSession();
  const searchParams = useSearchParams();
  const requestedOrgId = searchParams.get('org');

  const [status, setStatus] = useState<WorkspaceStatus>('loading');
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` triggers manual retries.
  useEffect(() => {
    if (session.status !== 'authenticated') {
      if (session.status === 'unauthenticated') {
        setOrganisations([]);
        setSelectedId(null);
        setStatus('ready');
      }
      return;
    }

    let cancelled = false;
    setStatus('loading');

    fetchOrganisations()
      .then((loaded) => {
        if (cancelled) return;
        setOrganisations(loaded);
        const stored = readStoredOrganisationId();
        const nextId = resolveSelectedOrganisationId(loaded, requestedOrgId, stored);
        setSelectedId(nextId);
        if (nextId) writeStoredOrganisationId(nextId);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [session.status, session.access?.user.userId, attempt]);

  // Keep selected organisation synced if `?org=<id>` changes to a valid member org.
  useEffect(() => {
    if (status !== 'ready' || !requestedOrgId) return;
    if (organisations.some((org) => org.id === requestedOrgId)) {
      setSelectedId(requestedOrgId);
      writeStoredOrganisationId(requestedOrgId);
    }
  }, [status, requestedOrgId, organisations]);

  const invalidRequestedOrganisation = useMemo(() => {
    if (status !== 'ready' || !requestedOrgId) return false;
    return !organisations.some((org) => org.id === requestedOrgId);
  }, [status, requestedOrgId, organisations]);

  const selectOrganisation = useCallback(
    (organisationId: string) => {
      if (!organisations.some((org) => org.id === organisationId)) return;
      setSelectedId(organisationId);
      writeStoredOrganisationId(organisationId);
    },
    [organisations],
  );

  const createWorkspace = useCallback(async (name: string): Promise<Organisation> => {
    const created = await createOrganisation({ name });
    setOrganisations((prev) => {
      const merged = prev.some((o) => o.id === created.id) ? prev : [...prev, created];
      return merged.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      );
    });
    setSelectedId(created.id);
    writeStoredOrganisationId(created.id);
    setStatus('ready');
    if (hasPendingPublicIntake()) {
      try {
        await persistPendingPublicIntake(created.id, created.name);
      } catch {
        // Keep pending intake in browser storage so `/app/chat` can retry on load.
      }
    }
    return created;
  }, []);

  const renameWorkspace = useCallback(
    async (organisationId: string, name: string): Promise<Organisation> => {
      const updated = await renameOrganisation(organisationId, { name });
      setOrganisations((prev) =>
        prev
          .map((org) => (org.id === updated.id ? updated : org))
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
      );
      return updated;
    },
    [],
  );

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const selectedOrganisation = useMemo(
    () => organisations.find((org) => org.id === selectedId) ?? organisations[0] ?? null,
    [organisations, selectedId],
  );

  // If the signed-in client already has a workspace while a public `/chat` intake is pending,
  // persist it automatically once and clear browser draft storage.
  useEffect(() => {
    if (status !== 'ready' || !selectedOrganisation || !hasPendingPublicIntake()) return;
    void persistPendingPublicIntake(selectedOrganisation.id, selectedOrganisation.name).catch(
      () => {},
    );
  }, [status, selectedOrganisation]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      status,
      organisations,
      selectedOrganisationId: selectedOrganisation?.id ?? null,
      selectedOrganisation,
      invalidRequestedOrganisation,
      canCreateMore: organisations.length < MAX_ORGANISATIONS_PER_USER,
      maxOrganisations: MAX_ORGANISATIONS_PER_USER,
      selectOrganisation,
      createWorkspace,
      renameWorkspace,
      retry,
    }),
    [
      status,
      organisations,
      selectedOrganisation,
      invalidRequestedOrganisation,
      selectOrganisation,
      createWorkspace,
      renameWorkspace,
      retry,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

/**
 * Loads the signed-in client's real organisations from `/api/v1/organisations`, tracks the
 * selected workspace in `sessionStorage`, and exposes `createWorkspace` for onboarding and the
 * `WorkspaceSwitcher`.
 */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <WorkspaceProviderInner>{children}</WorkspaceProviderInner>
    </Suspense>
  );
}

export function useWorkspaces(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaces must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
