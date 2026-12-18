import { describe, expect, it } from 'vitest';
import {
  BRAND_NAME_MAX_LENGTH,
  BrandSchema,
  MAX_ORGANISATIONS_PER_USER,
  ORGANISATION_NAME_MAX_LENGTH,
  OrganisationMemberRoleSchema,
  OrganisationMemberSchema,
  OrganisationSchema,
} from './tenancy.js';

const ORG_ID = '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60';
const USER_ID = '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61';
const MEMBER_ID = '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62';
const BRAND_ID = '0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a63';
const CREATED_AT = '2026-12-18T10:00:00+06:00';
const UPDATED_AT = '2026-12-18T04:00:00Z';

describe('tenancy contracts', () => {
  describe('happy paths', () => {
    it('exports expected tenancy limits', () => {
      expect(ORGANISATION_NAME_MAX_LENGTH).toBe(200);
      expect(BRAND_NAME_MAX_LENGTH).toBe(200);
      expect(MAX_ORGANISATIONS_PER_USER).toBe(5);
    });

    it('parses a valid organisation', () => {
      const parsed = OrganisationSchema.parse({
        id: ORG_ID,
        name: 'Kanchan Bake House',
        createdByUserId: USER_ID,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      expect(parsed).toEqual({
        id: ORG_ID,
        name: 'Kanchan Bake House',
        createdByUserId: USER_ID,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });
    });

    it('parses owner and member organisation memberships', () => {
      for (const role of ['owner', 'member'] as const) {
        const parsed = OrganisationMemberSchema.parse({
          id: MEMBER_ID,
          organisationId: ORG_ID,
          userId: USER_ID,
          role,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        });

        expect(parsed.role).toBe(role);
      }
    });

    it('parses a valid brand', () => {
      const parsed = BrandSchema.parse({
        id: BRAND_ID,
        organisationId: ORG_ID,
        name: 'Kanchan Patisserie',
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      expect(parsed.name).toBe('Kanchan Patisserie');
    });
  });

  describe('edge cases', () => {
    it('trims surrounding whitespace and accepts Unicode and emoji names', () => {
      const org = OrganisationSchema.parse({
        id: ORG_ID,
        name: '  কাঞ্চন বেক হাউস 🥐  ',
        createdByUserId: USER_ID,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      const brand = BrandSchema.parse({
        id: BRAND_ID,
        organisationId: ORG_ID,
        name: '  ঢাকা ফ্যাশন ✨  ',
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });

      expect(org.name).toBe('কাঞ্চন বেক হাউস 🥐');
      expect(brand.name).toBe('ঢাকা ফ্যাশন ✨');
    });

    it('accepts names at the maximum allowed length', () => {
      const maxOrgName = 'a'.repeat(ORGANISATION_NAME_MAX_LENGTH);
      const maxBrandName = 'b'.repeat(BRAND_NAME_MAX_LENGTH);

      expect(
        OrganisationSchema.parse({
          id: ORG_ID,
          name: maxOrgName,
          createdByUserId: USER_ID,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).name,
      ).toBe(maxOrgName);

      expect(
        BrandSchema.parse({
          id: BRAND_ID,
          organisationId: ORG_ID,
          name: maxBrandName,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).name,
      ).toBe(maxBrandName);
    });
  });

  describe('error cases', () => {
    it('rejects blank or whitespace-only organisation and brand names', () => {
      expect(
        OrganisationSchema.safeParse({
          id: ORG_ID,
          name: '   ',
          createdByUserId: USER_ID,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).success,
      ).toBe(false);

      expect(
        BrandSchema.safeParse({
          id: BRAND_ID,
          organisationId: ORG_ID,
          name: '',
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).success,
      ).toBe(false);
    });

    it('rejects names longer than the maximum length', () => {
      expect(
        OrganisationSchema.safeParse({
          id: ORG_ID,
          name: 'a'.repeat(ORGANISATION_NAME_MAX_LENGTH + 1),
          createdByUserId: USER_ID,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).success,
      ).toBe(false);

      expect(
        BrandSchema.safeParse({
          id: BRAND_ID,
          organisationId: ORG_ID,
          name: 'b'.repeat(BRAND_NAME_MAX_LENGTH + 1),
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).success,
      ).toBe(false);
    });

    it('rejects invalid UUIDs, unsupported roles, and timestamps without offsets', () => {
      expect(OrganisationMemberRoleSchema.safeParse('admin').success).toBe(false);

      expect(
        OrganisationSchema.safeParse({
          id: 'not-a-uuid',
          name: 'Valid Org',
          createdByUserId: USER_ID,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }).success,
      ).toBe(false);

      expect(
        OrganisationMemberSchema.safeParse({
          id: MEMBER_ID,
          organisationId: ORG_ID,
          userId: USER_ID,
          role: 'admin',
          createdAt: '2026-12-18T10:00:00',
          updatedAt: UPDATED_AT,
        }).success,
      ).toBe(false);
    });
  });
});
