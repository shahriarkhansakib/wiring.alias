import type { CheckpointId, DemoState, RunStage } from '@alias/contracts';
import { vi } from 'vitest';
import { loadCheckpoint } from './checkpoints';
import { signIn, signOut } from './session';
import { forgetLoadedStateForTests, STORAGE_KEY } from './store';

/**
 * Helpers for the data layer's tests only (never imported by app code). They give each test a
 * fresh in-memory `localStorage` and a known starting checkpoint.
 */

/** The story's emails, so tests read like the story. */
export const FARZANA = 'farzana@kanchanbakehouse.example';
export const TANVIR = 'tanvir@alias.example';
export const NUSRAT = 'nusrat@alias.example';
export const RASHED = 'rashed@shaplaweaves.example';
export const TARIQ = 'tariq@padmapottery.example';
export const KAMRUL = 'kamrul@sreemangalleaf.example';
export const NADIA = 'nadia@karnafulileather.example';
export const SAMIRA = 'samira@bananibotanicals.example';
export const FAHIM = 'fahim@uttarafitwear.example';
export const MAHMUD = 'mahmud@gazipurnursery.example';

/** A `Storage` backed by a Map: what `localStorage` does, without a browser. */
export function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, String(value));
    },
  };
}

/** A `Storage` whose every method throws, like a blocked `localStorage`. */
export function createThrowingStorage(): Storage {
  const fail = () => {
    throw new Error('SecurityError: storage is blocked');
  };
  return {
    get length(): number {
      return fail();
    },
    clear: fail,
    getItem: fail,
    key: fail,
    removeItem: fail,
    setItem: fail,
  };
}

/**
 * Gives the next reads a fresh store, as if the page had just loaded: `storage` stands in for
 * `localStorage` (the demo every tab shares) and `tabStorage` for `sessionStorage` (this tab's
 * session). Both are empty by default; pass the same ones again to simulate a reload.
 */
export function freshStore(
  storage: Storage = createMemoryStorage(),
  tabStorage: Storage = createMemoryStorage(),
): Storage {
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', tabStorage);
  forgetLoadedStateForTests();
  return storage;
}

/** A fresh store at `checkpoint`, signed in as `email` (or signed out with `null`). */
export async function startAt(
  checkpoint: CheckpointId,
  email: string | null = null,
): Promise<void> {
  freshStore();
  await loadCheckpoint(checkpoint);
  if (email === null) await signOut();
  else await signIn({ email });
}

/**
 * A fresh store holding `state` (as if another tab had saved it), signed in as `email`. For states
 * no checkpoint reaches, such as another client's run in the studio.
 */
export async function startWith(state: DemoState, email: string): Promise<void> {
  freshStore(createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(state) }));
  await signIn({ email });
}

/** `state` with the organisation's runs moved to `stage` (only their stage changes). */
export function withRunsAt(state: DemoState, organisationId: string, stage: RunStage): DemoState {
  return {
    ...state,
    runs: state.runs.map((run) =>
      run.organisationId === organisationId ? { ...run, stage } : run,
    ),
  };
}
