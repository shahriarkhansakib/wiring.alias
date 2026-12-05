import { DEMO_STATE_SCHEMA_VERSION } from '@alias/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStartState } from '@/mocks/start-state';
import { buildCheckpoint, loadCheckpoint, resetDemo } from './checkpoints';
import { getSession, selectOrganisation, signIn } from './session';
import { getStoreVersion, readState, STORAGE_KEY, subscribe } from './store';
import {
  createMemoryStorage,
  createThrowingStorage,
  FARZANA,
  freshStore,
  NUSRAT,
  TANVIR,
} from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the demo store', () => {
  describe('happy paths', () => {
    it('starts at the start fixtures when nothing is saved', () => {
      freshStore();
      expect(readState()).toEqual(createStartState());
    });

    it('saves after an action, and a fresh load reads it back', async () => {
      const storage = freshStore();
      await signIn({ email: FARZANA });
      expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').session.personaId).toBe(
        'persona-farzana',
      );

      freshStore(storage);
      expect((await getSession()).persona?.name).toBe('Farzana Akter');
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
      ['an empty string', ''],
      ['the string "null"', 'null'],
    ])('falls back to start when the saved demo is %s', (_label, saved) => {
      freshStore(createMemoryStorage({ [STORAGE_KEY]: saved }));
      expect(readState()).toEqual(createStartState());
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
