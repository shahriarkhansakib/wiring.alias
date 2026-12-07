import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectMeta, getMetaConnection, listMetaAdAccounts } from './meta';
import { FARZANA, NUSRAT, RASHED, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';

describe('Meta connection', () => {
  describe('happy paths', () => {
    it('the client connects the fake ad account and Page', async () => {
      await startAt('creatives_approved', FARZANA);
      await connectMeta({ organisationId: KANCHAN, adAccountId: 'act_1000000001' });
      expect(await getMetaConnection(KANCHAN)).toMatchObject({
        status: 'connected',
        adAccountName: 'Kanchan Bake House Ads',
        adAccountId: 'act_1000000001',
        pageName: 'Kanchan Bake House',
        connectedBy: 'persona-farzana',
      });
    });

    it('staff see the connection status', async () => {
      await startAt('meta_connected', TANVIR);
      expect((await getMetaConnection(KANCHAN)).status).toBe('connected');
    });
  });

  describe('edge cases', () => {
    it('is available before any run (D9: always in settings)', async () => {
      await startAt('start', FARZANA);
      await connectMeta({ organisationId: 'org-kanchan-catering', adAccountId: 'act_1000000002' });
      expect((await getMetaConnection('org-kanchan-catering')).status).toBe('connected');
    });
  });

  describe('error cases', () => {
    it('connecting twice is invalid_transition', async () => {
      await startAt('meta_connected', FARZANA);
      await expect(
        connectMeta({ organisationId: KANCHAN, adAccountId: 'act_1000000001' }),
      ).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('staff can’t connect a client’s account (forbidden)', async () => {
      await startAt('creatives_approved', NUSRAT);
      await expect(
        connectMeta({ organisationId: KANCHAN, adAccountId: 'act_1000000001' }),
      ).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('an ad account Meta doesn’t offer for the organisation is not_found', async () => {
      await startAt('creatives_approved', FARZANA);
      await expect(
        connectMeta({ organisationId: KANCHAN, adAccountId: 'act_1000000002' }),
      ).rejects.toMatchObject({ code: 'not_found' });
      expect((await getMetaConnection(KANCHAN)).status).toBe('not_connected');
    });

    it('another client can’t connect or read it (forbidden)', async () => {
      await startAt('creatives_approved', RASHED);
      await expect(
        connectMeta({ organisationId: KANCHAN, adAccountId: 'act_1000000001' }),
      ).rejects.toMatchObject({
        code: 'forbidden',
      });
      await expect(getMetaConnection(KANCHAN)).rejects.toMatchObject({ code: 'forbidden' });
    });
  });
});

describe('listMetaAdAccounts (the simulated consent step)', () => {
  describe('happy paths', () => {
    it('offers the client the one fake ad account and its Page', async () => {
      await startAt('creatives_approved', FARZANA);
      expect(await listMetaAdAccounts(KANCHAN)).toEqual([
        {
          adAccountName: 'Kanchan Bake House Ads',
          adAccountId: 'act_1000000001',
          pageName: 'Kanchan Bake House',
        },
      ]);
    });
  });

  describe('edge cases', () => {
    it('each workspace offers its own account', async () => {
      await startAt('start', FARZANA);
      const [account] = await listMetaAdAccounts('org-kanchan-catering');
      expect(account?.adAccountName).toBe('Kanchan Catering Ads');
    });

    it('returns a copy: changing it changes nothing', async () => {
      await startAt('start', FARZANA);
      const [account] = await listMetaAdAccounts(KANCHAN);
      if (account) account.adAccountName = 'Changed';
      expect((await listMetaAdAccounts(KANCHAN))[0]?.adAccountName).toBe('Kanchan Bake House Ads');
    });
  });

  describe('error cases', () => {
    it('staff can’t list a client’s accounts (forbidden)', async () => {
      await startAt('creatives_approved', TANVIR);
      await expect(listMetaAdAccounts(KANCHAN)).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('another client can’t list them (forbidden)', async () => {
      await startAt('creatives_approved', RASHED);
      await expect(listMetaAdAccounts(KANCHAN)).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('an unknown organisation is not_found', async () => {
      await startAt('start', FARZANA);
      await expect(listMetaAdAccounts('org-nobody')).rejects.toMatchObject({ code: 'not_found' });
    });
  });
});
