import { describe, expect, it } from 'vitest';
import { MetaConnectionSchema } from './meta-connection.js';

const notConnected = {
  organisationId: 'org-kanchan-bake-house',
  status: 'not_connected',
  adAccountName: null,
  adAccountId: null,
  pageName: null,
  connectedAt: null,
  connectedBy: null,
};
const connected = {
  organisationId: 'org-kanchan-bake-house',
  status: 'connected',
  adAccountName: 'Kanchan Bake House Ads',
  adAccountId: 'act_1000000001',
  pageName: 'Kanchan Bake House',
  connectedAt: '2026-11-03T09:00:00+06:00',
  connectedBy: 'persona-farzana',
};

describe('MetaConnectionSchema', () => {
  describe('happy paths', () => {
    it('accepts a connection that is not connected yet', () => {
      expect(MetaConnectionSchema.parse(notConnected)).toEqual(notConnected);
    });

    it('accepts a connected ad account', () => {
      expect(MetaConnectionSchema.parse(connected)).toEqual(connected);
    });
  });

  describe('edge cases', () => {
    it('accepts a Page name in Bangla', () => {
      const bangla = { ...connected, pageName: 'কাঞ্চন বেক হাউস' };
      expect(MetaConnectionSchema.safeParse(bangla).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['connected with no ad account', { ...connected, adAccountId: null }],
      ['connected with no one who connected it', { ...connected, connectedBy: null }],
      ['not connected but naming an account', { ...notConnected, adAccountName: 'Ads' }],
      ['an unknown status', { ...connected, status: 'pending' }],
    ])('rejects %s', (_label, value) => {
      expect(MetaConnectionSchema.safeParse(value).success).toBe(false);
    });
  });
});
