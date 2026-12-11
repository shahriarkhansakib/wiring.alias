// Demo state lives only in the browser. Importing this module from a Server Component fails the
// build, so the server can never render (or mismatch) demo data. See src/lib/data/AGENTS.md.
import 'client-only';
import {
  type DemoSession,
  DemoSessionSchema,
  type DemoState,
  DemoStateSchema,
} from '@alias/contracts';
import { createStartState } from '@/mocks/start-state';
import { keepValidSession } from './session-rules';

/**
 * The one store: the whole demo as a `DemoState`, in memory, saved in two parts.
 *
 * - **The demo** (every record, the clock) goes to `localStorage`, which every tab of the browser
 *   shares. It is saved signed out, so it is still a valid `DemoState`.
 * - **The session** (who is signed in, which workspace) goes to `sessionStorage`, which is per
 *   tab. So Farzana can stay signed in in one tab and Tanvir in another.
 * - In memory the two are one `DemoState`, so transitions, checkpoints and `DemoStateSchema` see
 *   a single object.
 * - Loaded lazily, the first time anything reads it in the browser. Both parts are validated; a
 *   missing, unreadable, invalid or older saved demo falls back to the `start` fixtures, and a bad
 *   session to signed out, so a broken save can't crash the app.
 * - **Other tabs:** when another tab saves the demo, the browser fires a `storage` event here. The
 *   store reloads the demo, keeps this tab's session (if it is still valid) and tells subscribers,
 *   so this tab updates live and never saves over the other tab's change with a stale copy.
 * - Every storage call is in `try/catch`: storage can throw (private browsing, quota, a blocked
 *   iframe). Then the demo still works, in memory only.
 * - `commit` applies a pure transition, validates the result, saves it and tells subscribers
 *   (`useDemoQuery`), so every component reading the demo updates together.
 */

/** The `localStorage` key of the shared demo. Raise the `v1` with `DEMO_STATE_SCHEMA_VERSION`. */
export const STORAGE_KEY = 'alias-demo:v1';
/** The `sessionStorage` key of this tab's session. */
export const SESSION_STORAGE_KEY = 'alias-demo:v1:session';

const SIGNED_OUT: DemoSession = { personaId: null, selectedOrganisationId: null };

let loadedState: DemoState | null = null;
let version = 0;
const listeners = new Set<() => void>();
/** Where the `storage` listener is registered (the browser's `window`), once. */
let listeningTo: EventTarget | null = null;

/** `localStorage` or `sessionStorage`, or `null` where there is none or touching it throws. */
function browserStorage(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return globalThis[kind] ?? null;
  } catch {
    return null;
  }
}

/** Reads one saved raw string, or `null` when it is missing or unreadable. */
function readSavedRaw(kind: 'localStorage' | 'sessionStorage', key: string): string | null {
  try {
    return browserStorage(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Parses one saved JSON string, or `null` when missing or invalid JSON. */
function parseSavedJson(raw: string | null): unknown {
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Reads and parses one saved item, or `null` when it is missing, unreadable or not JSON. */
function readSaved(kind: 'localStorage' | 'sessionStorage', key: string): unknown {
  return parseSavedJson(readSavedRaw(kind, key));
}

/** The shared demo, or a fresh `start` state when there is nothing valid to load. */
function loadSharedState(): DemoState {
  const parsed = DemoStateSchema.safeParse(readSaved('localStorage', STORAGE_KEY));
  return parsed.success ? parsed.data : createStartState();
}

/** This tab's saved session, or signed out. */
function loadTabSession(): DemoSession {
  const parsed = DemoSessionSchema.safeParse(readSaved('sessionStorage', SESSION_STORAGE_KEY));
  return parsed.success ? parsed.data : SIGNED_OUT;
}

/** The shared demo with this tab's session, made valid for it. */
function combine(shared: DemoState, session: DemoSession): DemoState {
  return { ...shared, session: keepValidSession(shared, session) };
}

/** The saved demo and this tab's session, or the `start` state when nothing valid is saved. */
export function loadSavedState(): DemoState {
  return combine(loadSharedState(), loadTabSession());
}

function write(kind: 'localStorage' | 'sessionStorage', key: string, value: unknown): void {
  try {
    browserStorage(kind)?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked: keep going in memory.
  }
}

function save(state: DemoState): void {
  write('localStorage', STORAGE_KEY, { ...state, session: SIGNED_OUT });
  write('sessionStorage', SESSION_STORAGE_KEY, state.session);
}

function notify(): void {
  version += 1;
  for (const listener of listeners) listener();
}

/**
 * Another tab saved the demo: reload it, keep this tab's session, and update every reader.
 * `key === null` means another tab cleared all of `localStorage`.
 */
function onOtherTabSaved(event: Event): void {
  const { key } = event as StorageEvent;
  if (key !== STORAGE_KEY && key !== null) return;
  loadedState = combine(loadSharedState(), loadedState?.session ?? loadTabSession());
  notify();
}

/** Starts listening for other tabs' saves, once, and only where there is a browser window. */
function listenToOtherTabs(): void {
  if (listeningTo !== null) return;
  const target = (globalThis as { window?: EventTarget }).window;
  if (typeof target?.addEventListener !== 'function') return;
  target.addEventListener('storage', onOtherTabSaved);
  listeningTo = target;
}

/** The current demo state. Callers must not change it; transitions return new objects. */
export function readState(): DemoState {
  if (loadedState === null) {
    loadedState = loadSavedState();
    listenToOtherTabs();
  }
  return loadedState;
}

/**
 * Applies a pure transition to the current state, then saves and notifies. The transition throws a
 * `DemoError` for an invalid move, and then nothing changes. The result is validated, so a bug in
 * a transition fails loudly instead of saving a broken demo.
 */
export function commit(transition: (state: DemoState) => DemoState): DemoState {
  const current = readState();
  // Re-read shared localStorage before and after running the transition so concurrent writes in
  // another tab (e.g. an open Inbox tab marking read while a client tab writes) are never lost.
  for (let attempt = 0; attempt < 3; attempt++) {
    const rawBefore = readSavedRaw('localStorage', STORAGE_KEY);
    const parsed = DemoStateSchema.safeParse(parseSavedJson(rawBefore));
    const latest = parsed.success ? combine(parsed.data, current.session) : current;
    const next = DemoStateSchema.parse(transition(latest));
    const rawAfter = readSavedRaw('localStorage', STORAGE_KEY);
    if (attempt < 2 && rawAfter !== rawBefore) continue;
    loadedState = next;
    save(next);
    notify();
    return next;
  }
  throw new Error('Failed to commit demo state after concurrent storage updates.');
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

/** Tests only: forget the loaded state and stop listening, so the next read starts afresh. */
export function forgetLoadedStateForTests(): void {
  listeningTo?.removeEventListener('storage', onOtherTabSaved);
  listeningTo = null;
  loadedState = null;
  version = 0;
  listeners.clear();
}
