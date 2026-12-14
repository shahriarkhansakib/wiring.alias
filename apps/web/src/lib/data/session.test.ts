import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSession, listDemoPersonas, selectOrganisation, signIn, signOut } from './session';
import {
  FAHIM,
  FARZANA,
  KAMRUL,
  MAHMUD,
  NADIA,
  NUSRAT,
  RASHED,
  SAMIRA,
  startAt,
  TANVIR,
  TARIQ,
} from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('session: sign-in, sign-out and the workspace switcher', () => {
  describe('happy paths', () => {
    it('signs a client in, with their first organisation selected', async () => {
      await startAt('start');
      await signIn({ email: FARZANA });
      const session = await getSession();
      expect(session.persona?.name).toBe('Farzana Akter');
      expect(session.selectedOrganisationId).toBe('org-kanchan-bake-house');
    });

    it('signs staff in with no organisation selected', async () => {
      await startAt('start');
      await signIn({ email: TANVIR });
      expect(await getSession()).toMatchObject({
        persona: { role: 'operator' },
        selectedOrganisationId: null,
      });
    });

    it('switches workspace to the client’s other organisation', async () => {
      await startAt('start', FARZANA);
      await selectOrganisation({ organisationId: 'org-kanchan-catering' });
      expect((await getSession()).selectedOrganisationId).toBe('org-kanchan-catering');
    });

    it('signs out', async () => {
      await startAt('start', FARZANA);
      await signOut();
      expect(await getSession()).toEqual({ persona: null, selectedOrganisationId: null });
    });

    it('lists the View as personas: client owner, operator, admin', async () => {
      await startAt('start');
      const personas = await listDemoPersonas();
      expect(personas.map((p) => p.name)).toEqual([
        'Farzana Akter',
        'Tanvir Hasan',
        'Nusrat Jahan',
      ]);
    });

    it('new client owner emails resolve by signIn while listDemoPersonas stays at three', async () => {
      await startAt('start');
      for (const [email, orgId] of [
        [TARIQ, 'org-padma-pottery'],
        [KAMRUL, 'org-sreemangal-leaf'],
        [NADIA, 'org-karnafuli-leather'],
        [SAMIRA, 'org-banani-botanicals'],
        [FAHIM, 'org-uttara-fitwear'],
        [MAHMUD, 'org-gazipur-nursery'],
      ] as const) {
        await signIn({ email });
        expect((await getSession()).selectedOrganisationId).toBe(orgId);
      }
      expect((await listDemoPersonas()).map((p) => p.name)).toEqual([
        'Farzana Akter',
        'Tanvir Hasan',
        'Nusrat Jahan',
      ]);
    });
  });

  describe('edge cases', () => {
    it('ignores case and spaces in the email', async () => {
      await startAt('start');
      await signIn({ email: '  Farzana@KanchanBakeHouse.example ' });
      expect((await getSession()).persona?.id).toBe('persona-farzana');
    });

    it('signing in again as someone else replaces the session', async () => {
      await startAt('start', FARZANA);
      await signIn({ email: NUSRAT });
      expect(await getSession()).toMatchObject({
        persona: { id: 'persona-nusrat' },
        selectedOrganisationId: 'org-kanchan-bake-house',
      });
    });

    it('a persona who can’t see the selected organisation gets their own default', async () => {
      await startAt('start', RASHED);
      await signIn({ email: FARZANA });
      expect((await getSession()).selectedOrganisationId).toBe('org-kanchan-bake-house');
    });

    it('signing out twice is harmless', async () => {
      await startAt('start');
      await signOut();
      expect((await getSession()).persona).toBeNull();
    });
  });

  describe('error cases', () => {
    it('rejects an email no persona has with unknown_email', async () => {
      await startAt('start');
      await expect(signIn({ email: 'someone@example.com' })).rejects.toMatchObject({
        code: 'unknown_email',
      });
    });

    it('a client can’t select another client’s organisation (forbidden)', async () => {
      await startAt('start', FARZANA);
      await expect(
        selectOrganisation({ organisationId: 'org-shapla-weaves' }),
      ).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('selecting an organisation needs a sign-in', async () => {
      await startAt('start');
      await expect(
        selectOrganisation({ organisationId: 'org-kanchan-bake-house' }),
      ).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('selecting an unknown organisation is not_found', async () => {
      await startAt('start', NUSRAT);
      await expect(selectOrganisation({ organisationId: 'org-nowhere' })).rejects.toMatchObject({
        code: 'not_found',
      });
    });
  });
});
