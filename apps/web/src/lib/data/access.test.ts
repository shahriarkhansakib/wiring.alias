import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrief } from './briefs';
import { getCampaign, listCampaigns } from './campaigns';
import { getOrganisationConversation, listConversations } from './conversations';
import { listKnowledgeFacts } from './knowledge';
import { getMetaConnection } from './meta';
import { getOrganisation, listClientsFor, listStaff } from './organisations';
import { getCurrentRun, getRun, listRuns } from './runs';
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

const KANCHAN = 'org-kanchan-bake-house';
const CATERING = 'org-kanchan-catering';
const SHAPLA = 'org-shapla-weaves';
const PADMA = 'org-padma-pottery';
const SREEMANGAL = 'org-sreemangal-leaf';
const KARNAFULI = 'org-karnafuli-leather';
const BANANI = 'org-banani-botanicals';
const UTTARA = 'org-uttara-fitwear';
const GAZIPUR = 'org-gazipur-nursery';

/** Every read of one organisation's data, so a test can check them all at once. */
const readsOf = (organisationId: string) => [
  () => getOrganisation(organisationId),
  () => getCurrentRun(organisationId),
  () => listRuns(organisationId),
  () => listCampaigns(organisationId),
  () => listKnowledgeFacts(organisationId),
  () => getMetaConnection(organisationId),
  () => getOrganisationConversation(organisationId),
];

describe('access rules in the data layer (D2)', () => {
  describe('happy paths', () => {
    it('a client lists only their own organisations', async () => {
      await startAt('start', FARZANA);
      expect((await listClientsFor()).map((o) => o.id)).toEqual([KANCHAN, CATERING]);
    });

    it('an operator lists only the clients assigned to them', async () => {
      await startAt('start', TANVIR);
      expect((await listClientsFor()).map((o) => o.id)).toEqual([
        KANCHAN,
        CATERING,
        SREEMANGAL,
        GAZIPUR,
      ]);
    });

    it('an admin lists every client and reads Shapla Weaves plus batch-1 and batch-2 clients', async () => {
      await startAt('results_in', NUSRAT);
      expect((await listClientsFor()).map((o) => o.id)).toEqual([
        KANCHAN,
        CATERING,
        SHAPLA,
        PADMA,
        SREEMANGAL,
        KARNAFULI,
        BANANI,
        UTTARA,
        GAZIPUR,
      ]);
      for (const orgId of [SHAPLA, PADMA, SREEMANGAL, KARNAFULI, BANANI, UTTARA, GAZIPUR]) {
        for (const read of readsOf(orgId)) await expect(read()).resolves.toBeDefined();
      }
    });

    it('an admin can list an operator’s clients', async () => {
      await startAt('start', NUSRAT);
      expect((await listClientsFor('persona-tanvir')).map((o) => o.id)).toEqual([
        KANCHAN,
        CATERING,
        SREEMANGAL,
        GAZIPUR,
      ]);
    });

    it('staff list the staff: operators and admins only', async () => {
      await startAt('start', TANVIR);
      expect((await listStaff()).map((p) => p.name)).toEqual(['Tanvir Hasan', 'Nusrat Jahan']);
    });
  });

  describe('edge cases', () => {
    it('an organisation with no run reads as null, not as an error', async () => {
      await startAt('start', FARZANA);
      expect(await getCurrentRun(CATERING)).toBeNull();
      expect(await listRuns(CATERING)).toEqual([]);
    });

    it('a missing record is null; a record you may not see is forbidden', async () => {
      await startAt('start', TANVIR);
      expect(await getRun('run-404')).toBeNull();
      await expect(getRun('run-shapla-1')).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('staff see only the conversations of their clients (plus new visitor intakes)', async () => {
      await startAt('intake_in_progress', TANVIR);
      const conversations = await listConversations();
      expect(conversations.every((c) => c.organisationId !== SHAPLA)).toBe(true);
    });
  });

  describe('error cases', () => {
    it('an operator can’t read anything of Shapla Weaves, Padma Pottery, Karnafuli Leatherworks, Banani Botanicals, or Uttara Fitwear (forbidden)', async () => {
      await startAt('results_in', TANVIR);
      for (const blocked of [SHAPLA, PADMA, KARNAFULI, BANANI, UTTARA]) {
        expect((await listClientsFor()).some((o) => o.id === blocked)).toBe(false);
        for (const read of readsOf(blocked)) {
          await expect(read()).rejects.toMatchObject({ code: 'forbidden' });
        }
      }
      await expect(getCampaign('campaign-shapla-1')).rejects.toMatchObject({ code: 'forbidden' });
      await expect(getBrief('run-shapla-1')).rejects.toMatchObject({ code: 'forbidden' });
      await expect(getBrief('run-karnafuli-1')).rejects.toMatchObject({ code: 'forbidden' });
      await expect(getBrief('run-banani-1')).rejects.toMatchObject({ code: 'forbidden' });
      await expect(getBrief('run-uttara-1')).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('a client can’t read another organisation (forbidden)', async () => {
      await startAt('results_in', RASHED);
      for (const orgId of [KANCHAN, PADMA, SREEMANGAL, KARNAFULI, BANANI, UTTARA, GAZIPUR]) {
        for (const read of readsOf(orgId)) {
          await expect(read()).rejects.toMatchObject({ code: 'forbidden' });
        }
      }
      for (const ownerEmail of [FARZANA, TARIQ, KAMRUL, NADIA, SAMIRA, FAHIM, MAHMUD]) {
        await startAt('start', ownerEmail);
        for (const blocked of [
          SHAPLA,
          PADMA,
          SREEMANGAL,
          KARNAFULI,
          BANANI,
          UTTARA,
          GAZIPUR,
        ].filter(
          (id) =>
            !(
              (ownerEmail === TARIQ && id === PADMA) ||
              (ownerEmail === KAMRUL && id === SREEMANGAL) ||
              (ownerEmail === NADIA && id === KARNAFULI) ||
              (ownerEmail === SAMIRA && id === BANANI) ||
              (ownerEmail === FAHIM && id === UTTARA) ||
              (ownerEmail === MAHMUD && id === GAZIPUR)
            ),
        )) {
          await expect(getOrganisation(blocked)).rejects.toMatchObject({ code: 'forbidden' });
        }
      }
    });

    it('reads need a sign-in (not_signed_in)', async () => {
      await startAt('results_in');
      for (const read of readsOf(KANCHAN)) {
        await expect(read()).rejects.toMatchObject({ code: 'not_signed_in' });
      }
      await expect(listClientsFor()).rejects.toMatchObject({ code: 'not_signed_in' });
    });

    it('a non-admin can’t list someone else’s clients; a client can’t list the staff', async () => {
      await startAt('start', FARZANA);
      await expect(listClientsFor('persona-nusrat')).rejects.toMatchObject({ code: 'forbidden' });
      await expect(listStaff()).rejects.toMatchObject({ code: 'forbidden' });
    });
  });
});
