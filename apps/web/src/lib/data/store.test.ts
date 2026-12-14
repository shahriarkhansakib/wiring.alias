import { DEMO_STATE_SCHEMA_VERSION } from '@alias/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartState } from '@/mocks/start-state';
import { buildCheckpoint, loadCheckpoint, resetDemo } from './checkpoints';
import { getSession, selectOrganisation, signIn } from './session';
import { getStoreVersion, readState, SESSION_STORAGE_KEY, STORAGE_KEY, subscribe } from './store';
import {
  createMemoryStorage,
  createThrowingStorage,
  FARZANA,
  freshStore,
  NUSRAT,
  TANVIR,
} from './test-support';

// A stand-in for the browser's `window`, where the store listens for other tabs' saves.
let fakeWindow: EventTarget;
beforeEach(() => {
  fakeWindow = new EventTarget();
  vi.stubGlobal('window', fakeWindow);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * What the browser does when another tab saves: the item changes in the shared storage, then a
 * `storage` event fires in this tab. `key` null means the other tab cleared all of storage.
 */
function otherTabSaves(storage: Storage, key: string | null, value: string | null): void {
  if (key === null) storage.clear();
  else if (value !== null) storage.setItem(key, value);
  fakeWindow.dispatchEvent(Object.assign(new Event('storage'), { key }));
}

/** A checkpoint as another tab saves it: the shared demo, signed out. */
function savedDemo(checkpoint: Parameters<typeof buildCheckpoint>[0]): string {
  return JSON.stringify({
    ...buildCheckpoint(checkpoint),
    session: { personaId: null, selectedOrganisationId: null },
  });
}

describe('the demo store', () => {
  describe('happy paths', () => {
    it('starts at the start fixtures when nothing is saved', () => {
      freshStore();
      expect(readState()).toEqual(createStartState());
    });

    it('saves the demo for every tab and the session for this tab; a reload reads both', async () => {
      const shared = createMemoryStorage();
      const tab = createMemoryStorage();
      freshStore(shared, tab);
      await signIn({ email: FARZANA });
      expect(JSON.parse(tab.getItem(SESSION_STORAGE_KEY) ?? '{}').personaId).toBe(
        'persona-farzana',
      );
      expect(JSON.parse(shared.getItem(STORAGE_KEY) ?? '{}').session.personaId).toBeNull();

      freshStore(shared, tab); // reload this tab
      expect((await getSession()).persona?.name).toBe('Farzana Akter');
    });

    it('two tabs keep their own persona over one shared demo (S2)', async () => {
      const shared = createMemoryStorage();
      const farzanasTab = createMemoryStorage();
      freshStore(shared, farzanasTab);
      await signIn({ email: FARZANA });

      freshStore(shared, createMemoryStorage()); // a second tab
      await signIn({ email: TANVIR });

      freshStore(shared, farzanasTab); // back in the first tab
      expect((await getSession()).persona?.name).toBe('Farzana Akter');
    });

    it('another tab’s save updates this tab and tells subscribers (S1)', async () => {
      const shared = freshStore();
      await signIn({ email: FARZANA });
      const listener = vi.fn();
      subscribe(listener);

      otherTabSaves(shared, STORAGE_KEY, savedDemo('plan_approved'));

      expect(listener).toHaveBeenCalledTimes(1);
      const { session: _, ...expected } = buildCheckpoint('plan_approved');
      const { session, ...actual } = readState();
      expect(actual).toEqual(expected);
      expect(session.personaId).toBe('persona-farzana'); // this tab's persona stays
    });

    it('this tab’s next save keeps the other tab’s change instead of erasing it (S1)', async () => {
      const shared = freshStore();
      await loadCheckpoint('brief_in_staff_review');
      otherTabSaves(shared, STORAGE_KEY, savedDemo('brief_in_client_review')); // Tanvir approves

      await signIn({ email: FARZANA }); // this tab commits next
      const saved = JSON.parse(shared.getItem(STORAGE_KEY) ?? '{}');
      expect(
        saved.briefs.some((brief: { status: string }) => brief.status === 'client_review'),
      ).toBe(true);
    });

    it('commit builds on a direct localStorage write from another tab before any storage event arrives', async () => {
      const shared = freshStore();
      await loadCheckpoint('brief_in_staff_review');
      shared.setItem(STORAGE_KEY, savedDemo('brief_in_client_review'));

      await signIn({ email: FARZANA });
      const saved = JSON.parse(shared.getItem(STORAGE_KEY) ?? '{}');
      expect(
        saved.briefs.some((brief: { status: string }) => brief.status === 'client_review'),
      ).toBe(true);
    });

    it('resetDemo replaces the state with a checkpoint', async () => {
      freshStore();
      await resetDemo('plan_approved');
      const { session: _, ...expected } = buildCheckpoint('plan_approved');
      const { session: __, ...actual } = readState();
      expect(actual).toEqual(expected);
    });

    it('tells subscribers about every change', async () => {
      freshStore();
      const listener = vi.fn();
      const stop = subscribe(listener);
      const before = getStoreVersion();
      await signIn({ email: TANVIR });
      await resetDemo();
      expect(listener).toHaveBeenCalledTimes(2);
      expect(getStoreVersion()).toBe(before + 2);
      stop();
      await signIn({ email: NUSRAT });
      expect(listener).toHaveBeenCalledTimes(2);
    });
  });

  describe('edge cases', () => {
    it('resetDemo keeps the viewer signed in, with their workspace', async () => {
      freshStore();
      await signIn({ email: FARZANA });
      await selectOrganisation({ organisationId: 'org-kanchan-catering' });
      await resetDemo('brief_in_client_review');
      expect(readState().session).toEqual({
        personaId: 'persona-farzana',
        selectedOrganisationId: 'org-kanchan-catering',
      });
    });

    it('resetDemo signs nobody in when nobody was viewing', async () => {
      freshStore();
      await resetDemo('results_in');
      expect(readState().session).toEqual({ personaId: null, selectedOrganisationId: null });
    });

    it('loadCheckpoint keeps the session the replay ended with', async () => {
      freshStore();
      await loadCheckpoint('brief_in_client_review');
      expect(readState().session.personaId).toBe('persona-tanvir');
    });

    it('ignores a storage event for another key', async () => {
      const shared = freshStore();
      await signIn({ email: TANVIR });
      const before = readState();
      const listener = vi.fn();
      subscribe(listener);

      otherTabSaves(shared, 'some-other-app', '{}');

      expect(listener).not.toHaveBeenCalled();
      expect(readState()).toBe(before);
    });

    it('another tab clearing storage brings this tab back to start, still signed in', async () => {
      const shared = freshStore();
      await loadCheckpoint('plan_approved');
      await signIn({ email: NUSRAT });

      otherTabSaves(shared, null, null);

      const { session, ...actual } = readState();
      const { session: _, ...expected } = createStartState();
      expect(actual).toEqual(expected);
      expect(session.personaId).toBe('persona-nusrat');
    });

    it('listens for other tabs only once, however often the store is read', async () => {
      const shared = freshStore();
      readState();
      readState();
      const listener = vi.fn();
      subscribe(listener);
      otherTabSaves(shared, STORAGE_KEY, savedDemo('start'));
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('resetting to the same checkpoint twice gives the same state', async () => {
      freshStore();
      await resetDemo('meta_connected');
      const first = JSON.stringify(readState());
      await resetDemo('meta_connected');
      expect(JSON.stringify(readState())).toBe(first);
    });
  });

  describe('error cases', () => {
    it.each([
      ['invalid JSON', '{not json'],
      ['JSON that is not a state', JSON.stringify({ hello: 'world' })],
      [
        'a state that fails the schema',
        JSON.stringify({ ...createStartState(), runs: [{ id: 'x' }] }),
      ],
      [
        'an older schema version',
        JSON.stringify({ ...createStartState(), schemaVersion: DEMO_STATE_SCHEMA_VERSION - 1 }),
      ],
      [
        'schema version 5 from 3-client main',
        JSON.stringify({ ...createStartState(), schemaVersion: 5 }),
      ],
      [
        'schema version 5 from 3-client main',
        JSON.stringify({ ...createStartState(), schemaVersion: 5 }),
      ],
      ['an empty string', ''],
      ['the string "null"', 'null'],
    ])('falls back to start when the saved demo is %s', (_label, saved) => {
      freshStore(createMemoryStorage({ [STORAGE_KEY]: saved }));
      expect(readState()).toEqual(createStartState());
    });

    it('another tab saving invalid JSON falls back to start without throwing', async () => {
      const shared = freshStore();
      await loadCheckpoint('plan_approved');
      await signIn({ email: TANVIR });

      expect(() => otherTabSaves(shared, STORAGE_KEY, '{not json')).not.toThrow();

      expect(readState().runs).toEqual(createStartState().runs);
      expect(readState().session.personaId).toBe('persona-tanvir');
    });

    it.each([
      ['invalid JSON', '{not json'],
      [
        'a persona that doesn’t exist',
        '{"personaId":"persona-nobody","selectedOrganisationId":null}',
      ],
    ])('a saved tab session with %s loads signed out', (_label, saved) => {
      freshStore(createMemoryStorage(), createMemoryStorage({ [SESSION_STORAGE_KEY]: saved }));
      expect(readState().session).toEqual({ personaId: null, selectedOrganisationId: null });
    });

    it('a saved tab session with a workspace the persona can’t see gets their default one', () => {
      const saved = '{"personaId":"persona-farzana","selectedOrganisationId":"org-shapla-weaves"}';
      freshStore(createMemoryStorage(), createMemoryStorage({ [SESSION_STORAGE_KEY]: saved }));
      expect(readState().session).toEqual({
        personaId: 'persona-farzana',
        selectedOrganisationId: 'org-kanchan-bake-house',
      });
    });

    it('works in memory when sessionStorage throws', async () => {
      freshStore(createMemoryStorage(), createThrowingStorage());
      await signIn({ email: FARZANA });
      expect((await getSession()).persona?.id).toBe('persona-farzana');
    });

    it('works in memory when every localStorage call throws', async () => {
      freshStore(createThrowingStorage());
      expect(readState()).toEqual(createStartState());
      await signIn({ email: FARZANA });
      expect((await getSession()).persona?.id).toBe('persona-farzana');
    });

    it('works in memory when there is no localStorage at all', async () => {
      freshStore();
      vi.stubGlobal('localStorage', undefined);
      await signIn({ email: TANVIR });
      expect((await getSession()).persona?.id).toBe('persona-tanvir');
    });

    it('an invalid action changes nothing and notifies nobody', async () => {
      freshStore();
      const listener = vi.fn();
      subscribe(listener);
      const before = JSON.stringify(readState());
      await expect(signIn({ email: 'nobody@example.com' })).rejects.toMatchObject({
        code: 'unknown_email',
      });
      expect(JSON.stringify(readState())).toBe(before);
      expect(listener).not.toHaveBeenCalled();
    });

    it('resetDemo to an unknown checkpoint throws and keeps the state', async () => {
      freshStore();
      await resetDemo('plan_approved');
      await expect(resetDemo('nowhere' as never)).rejects.toMatchObject({ code: 'invalid_input' });
      expect(readState().runs.some((run) => run.stage === 'creatives')).toBe(true);
    });
  });
});
