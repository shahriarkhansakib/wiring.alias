import { describe, expect, it } from 'vitest';
import { ClientOrganisationSchema } from './client-organisation.js';

const organisation = {
  id: 'org-kanchan-bake-house',
  name: 'Kanchan Bake House',
  city: 'Dhanmondi, Dhaka',
  industry: 'Home bakery',
  assignedStaffIds: ['persona-tanvir'],
};

describe('ClientOrganisationSchema', () => {
  describe('happy paths', () => {
    it('accepts an organisation with an assigned operator', () => {
      expect(ClientOrganisationSchema.parse(organisation)).toEqual(organisation);
    });
  });

  describe('edge cases', () => {
    it('accepts an organisation assigned to nobody (only admins see it)', () => {
      const unassigned = { ...organisation, assignedStaffIds: [] };
      expect(ClientOrganisationSchema.safeParse(unassigned).success).toBe(true);
    });

    it('accepts a Bangla name', () => {
      const bangla = { ...organisation, name: 'কাঞ্চন বেক হাউস' };
      expect(ClientOrganisationSchema.safeParse(bangla).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['a blank name', { ...organisation, name: ' ' }],
      ['a missing city', { ...organisation, city: undefined }],
      ['an empty staff id', { ...organisation, assignedStaffIds: [''] }],
      ['no staff list', { ...organisation, assignedStaffIds: undefined }],
    ])('rejects %s', (_label, value) => {
      expect(ClientOrganisationSchema.safeParse(value).success).toBe(false);
    });
  });
});
