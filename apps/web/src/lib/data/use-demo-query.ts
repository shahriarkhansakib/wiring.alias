'use client';

import { type DependencyList, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { getStoreVersion, subscribe } from './store';

/**
 * Reads demo data in a client component and keeps it up to date.
 *
 * ```tsx
 * const brief = useDemoQuery(() => getBrief(runId), [runId]);
 * if (brief.status === 'loading') return <LoadingState … />;
 * if (brief.status === 'error') return <ErrorState onRetry={brief.retry} … />;
 * ```
 *
 * How it works:
 * - It watches the store's version with `useSyncExternalStore`. The **server snapshot is `null`**,
 *   so on the server and during hydration the hook is always `loading`: the server never renders
 *   demo data (which exists only in the browser), and the first browser render matches the
 *   server's HTML, so there is no hydration mismatch.
 * - After hydration, and again after every change any component commits, it runs the async query.
 *   Every component reading the demo updates together.
 * - Results arrive out of order when changes come quickly. Each run of the effect is cancelled by
 *   the next one (the effect's cleanup), so only the latest query's result is kept.
 * - Earlier data stays on screen while a store change re-runs the query, so a change doesn't flash
 *   "loading". When `deps` change (another run, another brief), it is `loading` until the new
 *   query answers: data for the old deps is never shown.
 * - A thrown error (`DemoError` such as `forbidden`) becomes `status: 'error'`; `retry` runs the
 *   query again.
 */
export type DemoQueryResult<T> =
  | { status: 'loading'; data: undefined; error: undefined; retry: () => void }
  | { status: 'success'; data: T; error: undefined; retry: () => void }
  | { status: 'error'; data: undefined; error: unknown; retry: () => void };

/** A query's result, with the deps it was run for, so data for other deps is never shown. */
type Outcome<T> =
  | { status: 'loading'; deps: DependencyList }
  | { status: 'success'; data: T; deps: DependencyList }
  | { status: 'error'; error: unknown; deps: DependencyList };

function sameDeps(a: DependencyList, b: DependencyList): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

/** The server (and hydration) never has a store version: demo data is browser-only. */
const getServerVersion = (): number | null => null;

export function useDemoQuery<T>(query: () => Promise<T>, deps: DependencyList): DemoQueryResult<T> {
  const storeVersion = useSyncExternalStore<number | null>(
    subscribe,
    getStoreVersion,
    getServerVersion,
  );
  const [outcome, setOutcome] = useState<Outcome<T>>({ status: 'loading', deps });
  const [attempt, setAttempt] = useState(0);

  // `query` is a new function on every render; `deps` says when it really changed, as with
  // useMemo. The store version and the retry count re-run it too.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller's deps stand in for `query`.
  useEffect(() => {
    if (storeVersion === null) return;
    let superseded = false;
    query().then(
      (data) => {
        if (!superseded) setOutcome({ status: 'success', data, deps });
      },
      (error: unknown) => {
        if (!superseded) setOutcome({ status: 'error', error, deps });
      },
    );
    return () => {
      superseded = true;
    };
  }, [storeVersion, attempt, ...deps]);

  const retry = useCallback(() => {
    setOutcome((current) => ({ status: 'loading', deps: current.deps }));
    setAttempt((count) => count + 1);
  }, []);

  // Earlier data stays on screen while a store change re-runs the same query, but not when the
  // deps changed: run A's brief must never show as run B's.
  if (storeVersion === null || outcome.status === 'loading' || !sameDeps(outcome.deps, deps)) {
    return { status: 'loading', data: undefined, error: undefined, retry };
  }
  if (outcome.status === 'error') {
    return { status: 'error', data: undefined, error: outcome.error, retry };
  }
  return { status: 'success', data: outcome.data, error: undefined, retry };
}
