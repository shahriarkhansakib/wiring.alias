// Demo state lives only in the browser. Importing this module from a Server Component fails the
// build, so the server can never render (or mismatch) demo data. See src/lib/data/AGENTS.md.
import 'client-only';
import { type DemoState, DemoStateSchema } from '@alias/contracts';
import { createStartState } from '@/mocks/start-state';

/**
 * The one store: the whole demo as a `DemoState`, in memory, saved to `localStorage`.
 *
 * - Loaded lazily, the first time anything reads it in the browser.
 * - Validated with `DemoStateSchema` on load. A missing, unreadable, invalid or older saved state
 *   falls back to the `start` fixtures, so a broken save can't crash the app.
 * - Every `localStorage` call is in `try/catch`: storage can throw (private browsing, quota, a
 *   blocked iframe). Then the demo still works, in memory only.
 * - `commit` applies a pure transition, validates the result, saves it and tells subscribers
 *   (`useDemoQuery`), so every component reading the demo updates together.
 */

/** The `localStorage` key. Raise the `v1` together with `DEMO_STATE_SCHEMA_VERSION`. */
export const STORAGE_KEY = 'alias-demo:v1';

let loadedState: DemoState | null = null;
let version = 0;
const listeners = new Set<() => void>();

/** `localStorage`, or `null` where there is none or touching it throws. */
function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The saved demo, or a fresh `start` state when there is nothing valid to load. */
export function loadSavedState(): DemoState {
  try {
    const saved = browserStorage()?.getItem(STORAGE_KEY);
    if (saved == null) return createStartState();
    const parsed = DemoStateSchema.safeParse(JSON.parse(saved));
    return parsed.success ? parsed.data : createStartState();
  } catch {
    return createStartState();
  }
}

function save(state: DemoState): void {
  try {
    browserStorage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is full or blocked: keep going in memory.
  }
}

/** The current demo state. Callers must not change it; transitions return new objects. */
export function readState(): DemoState {
  loadedState ??= loadSavedState();
  return loadedState;
}

/**
 * Applies a pure transition to the current state, then saves and notifies. The transition throws a
 * `DemoError` for an invalid move, and then nothing changes. The result is validated, so a bug in
 * a transition fails loudly instead of saving a broken demo.
 */
export function commit(transition: (state: DemoState) => DemoState): DemoState {
  const next = DemoStateSchema.parse(transition(readState()));
  loadedState = next;
  save(next);
  version += 1;
  for (const listener of listeners) listener();
  return next;
}

/** Calls `listener` after every change. Returns the function that stops it. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A number that changes on every commit: the snapshot `useDemoQuery` watches. */
export function getStoreVersion(): number {
  return version;
}

/** Tests only: forget the loaded state, so the next read loads from storage again. */
export function forgetLoadedStateForTests(): void {
  loadedState = null;
  version = 0;
  listeners.clear();
}
