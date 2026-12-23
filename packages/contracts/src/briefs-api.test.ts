import { describe, expect, it } from 'vitest';
import {
  ApproveBriefRequestSchema,
  BRIEF_COMMENT_MAX_LENGTH,
  BriefDtoSchema,
  BriefResponseSchema,
  GenerateBriefRequestSchema,
  LatestBriefResponseSchema,
  ListBriefsQuerySchema,
  ListBriefsResponseSchema,
  RequestBriefChangesRequestSchema,
  RequestBriefChangesResponseSchema,
} from './briefs-api.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000001';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000002';
const BRIEF_ID = '01955e6a-0000-7000-8000-000000000003';
const USER_ID = '01955e6a-0000-7000-8000-000000000004';
const NOW = '2026-12-20T10:00:00.000Z';

function makeBriefDto(overrides: Record<string, unknown> = {}) {
  return {
    id: BRIEF_ID,
    organisationId: ORG_ID,
    campaignId: CAMPAIGN_ID,
    version: 1,
    status: 'staff_review',
    businessName: 'Kanchan Bake House',
    offer: 'Custom cakes for birthdays and celebrations',
    goal: 'More orders through Facebook and Instagram messages',
    audience: {
      areas: ['Dhanmondi', 'Mohammadpur'],
      ageRange: { min: 22, max: 45 },
      interests: ['Birthday parties', 'Desserts and baking'],
    },
    budget: 3_000_000,
    durationDays: 14,
    keyMessage: 'Custom cakes, baked at home and delivered to your door',
    tone: 'Warm and friendly',
    createdByUserId: USER_ID,
    staffApprovedByUserId: null,
    staffApprovedAt: null,
    clientDecision: null,
    clientDecidedByUserId: null,
    clientDecidedAt: null,
    clientComment: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('briefs-api contracts', () => {
  describe('happy paths', () => {
    it('validates BriefDto and response envelopes', () => {
      const dto = BriefDtoSchema.parse(makeBriefDto());
      expect(dto.version).toBe(1);
      expect(BriefResponseSchema.parse({ brief: dto }).brief.id).toBe(BRIEF_ID);
      expect(LatestBriefResponseSchema.parse({ brief: null }).brief).toBeNull();
      expect(ListBriefsResponseSchema.parse({ items: [dto], total: 1 }).total).toBe(1);
    });

    it('validates queries and request payloads', () => {
      expect(ListBriefsQuerySchema.parse({ campaignId: CAMPAIGN_ID }).campaignId).toBe(CAMPAIGN_ID);
      expect(GenerateBriefRequestSchema.parse({ campaignId: CAMPAIGN_ID }).campaignId).toBe(
        CAMPAIGN_ID,
      );
      expect(ApproveBriefRequestSchema.parse({})).toEqual({});
      expect(ApproveBriefRequestSchema.parse({ internalOnly: true })).toEqual({
        internalOnly: true,
      });
      expect(RequestBriefChangesRequestSchema.parse({ comment: '  Add Eid gift boxes  ' })).toEqual(
        {
          comment: 'Add Eid gift boxes',
        },
      );
    });

    it('validates client decision response envelope', () => {
      const reviewed = makeBriefDto({
        status: 'changes_requested',
        staffApprovedByUserId: USER_ID,
        staffApprovedAt: NOW,
        clientDecision: 'changes_requested',
        clientDecidedByUserId: USER_ID,
        clientDecidedAt: NOW,
        clientComment: 'Please include Eid cookie boxes.',
      });
      const next = makeBriefDto({
        id: '01955e6a-0000-7000-8000-000000000005',
        version: 2,
        status: 'staff_review',
      });
      const parsed = RequestBriefChangesResponseSchema.parse({
        brief: reviewed,
        nextVersion: next,
      });
      expect(parsed.nextVersion.version).toBe(2);
    });
  });

  describe('validation failures', () => {
    it('rejects blank or over-limit change-request comments and unknown fields', () => {
      expect(() => RequestBriefChangesRequestSchema.parse({ comment: '   ' })).toThrow();
      expect(() =>
        RequestBriefChangesRequestSchema.parse({
          comment: 'x'.repeat(BRIEF_COMMENT_MAX_LENGTH + 1),
        }),
      ).toThrow();
      expect(() => ApproveBriefRequestSchema.parse({ extra: true })).toThrow();
      expect(() => ListBriefsQuerySchema.parse({ campaignId: 'not-a-uuid' })).toThrow();
    });
  });
});
