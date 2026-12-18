import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_NAME_MAX_LENGTH,
  CampaignDtoSchema,
  CreateCampaignRequestSchema,
  ListCampaignsResponseSchema,
  RenameCampaignRequestSchema,
} from './campaigns-api.js';

const VALID_UUID = '01955e6a-0000-7000-8000-000000000001';
const VALID_ORG_ID = '01955e6a-0000-7000-8000-000000000002';
const VALID_USER_ID = '01955e6a-0000-7000-8000-000000000003';
const VALID_TIME = '2026-12-18T10:00:00.000Z';

const sampleCampaign = {
  id: VALID_UUID,
  organisationId: VALID_ORG_ID,
  number: 1,
  name: 'Eid Eid-ul-Fitr Boost',
  stage: 'brief' as const,
  step: 'brief' as const,
  startedAt: VALID_TIME,
  createdByUserId: VALID_USER_ID,
  createdAt: VALID_TIME,
  updatedAt: VALID_TIME,
};

describe('campaigns-api contracts', () => {
  describe('happy paths', () => {
    it('accepts a valid CampaignDto', () => {
      expect(CampaignDtoSchema.parse(sampleCampaign)).toEqual(sampleCampaign);
    });

    it('accepts create and rename requests and paginated list responses', () => {
      expect(CreateCampaignRequestSchema.parse({ name: 'Winter Sale' })).toEqual({
        name: 'Winter Sale',
      });
      expect(RenameCampaignRequestSchema.parse({ name: 'Spring Sale' })).toEqual({
        name: 'Spring Sale',
      });
      expect(
        ListCampaignsResponseSchema.parse({
          items: [sampleCampaign],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        }),
      ).toMatchObject({ items: [sampleCampaign] });
    });
  });

  describe('edge cases', () => {
    it('trims whitespace around campaign names and accepts Unicode and max-length names', () => {
      expect(CreateCampaignRequestSchema.parse({ name: '  Pohela Boishakh  ' })).toEqual({
        name: 'Pohela Boishakh',
      });
      const unicodeName = 'ঈদ কালেকশন ২০২৬';
      expect(CreateCampaignRequestSchema.parse({ name: unicodeName }).name).toBe(unicodeName);

      const maxName = 'a'.repeat(CAMPAIGN_NAME_MAX_LENGTH);
      expect(RenameCampaignRequestSchema.parse({ name: maxName }).name).toHaveLength(
        CAMPAIGN_NAME_MAX_LENGTH,
      );
    });
  });

  describe('error cases', () => {
    it.each([
      ['empty name', ''],
      ['whitespace-only name', '   \t\n  '],
      ['name over max length', 'a'.repeat(CAMPAIGN_NAME_MAX_LENGTH + 1)],
    ])('rejects %s on create and rename', (_label, name) => {
      expect(CreateCampaignRequestSchema.safeParse({ name }).success).toBe(false);
      expect(RenameCampaignRequestSchema.safeParse({ name }).success).toBe(false);
    });

    it('rejects non-positive campaign numbers or invalid UUIDs', () => {
      expect(CampaignDtoSchema.safeParse({ ...sampleCampaign, number: 0 }).success).toBe(false);
      expect(CampaignDtoSchema.safeParse({ ...sampleCampaign, id: 'not-a-uuid' }).success).toBe(
        false,
      );
    });
  });
});
