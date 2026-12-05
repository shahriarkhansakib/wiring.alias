import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectMeta, getMetaConnection } from './meta';
import { FARZANA, NUSRAT, RASHED, startAt, TANVIR } from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

const KANCHAN = 'org-kanchan-bake-house';

describe('Meta connection', () => {
  describe('happy paths', () => {
    it('the client connects the fake ad account and Page', async () => {
      await startAt('creatives_approved', FARZANA);
      await connectMeta({ organisationId: KANCHAN });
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
      await connectMeta({ organisationId: 'org-kanchan-catering' });
      expect((await getMetaConnection('org-kanchan-catering')).status).toBe('connected');
    });
  });

  describe('error cases', () => {
    it('connecting twice is invalid_transition', async () => {
      await startAt('meta_connected', FARZANA);
      await expect(connectMeta({ organisationId: KANCHAN })).rejects.toMatchObject({
        code: 'invalid_transition',
      });
    });

    it('staff can’t connect a client’s account (forbidden)', async () => {
      await startAt('creatives_approved', NUSRAT);
      await expect(connectMeta({ organisationId: KANCHAN })).rejects.toMatchObject({
        code: 'forbidden',
      });
    });

    it('another client can’t connect or read it (forbidden)', async () => {
      await startAt('creatives_approved', RASHED);
      await expect(connectMeta({ organisationId: KANCHAN })).rejects.toMatchObject({
        code: 'forbidden',
      });
      await expect(getMetaConnection(KANCHAN)).rejects.toMatchObject({ code: 'forbidden' });
    });
  });
});
