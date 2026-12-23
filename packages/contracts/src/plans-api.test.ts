import { describe, expect, it } from 'vitest';
import {
  ApprovePlanRequestSchema,
  BudgetPlanDtoSchema,
  GeneratePlanRequestSchema,
  LatestPlanResponseSchema,
  ListPlansQuerySchema,
  ListPlansResponseSchema,
  PLAN_COMMENT_MAX_LENGTH,
  PLAN_MAX_AMOUNT_POISHA,
  PlanAllocationSchema,
  PlanAmountPoishaSchema,
  PlanExpectedMessagesSchema,
  PlannerQueueQuerySchema,
  PlannerQueueResponseSchema,
  PlanResponseSchema,
  RequestPlanChangesRequestSchema,
  RequestPlanChangesResponseSchema,
} from './plans-api.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000001';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000002';
const BRIEF_ID = '01955e6a-0000-7000-8000-000000000003';
const PLAN_ID = '01955e6a-0000-7000-8000-000000000004';
const USER_ID = '01955e6a-0000-7000-8000-000000000005';
const NOW = '2026-12-21T10:00:00.000Z';

function makePlanDto(overrides: Record<string, unknown> = {}) {
  return {
    id: PLAN_ID,
    organisationId: ORG_ID,
    campaignId: CAMPAIGN_ID,
    version: 1,
    status: 'staff_review',
    totalPoisha: 3_000_000,
    durationDays: 14,
    allocations: [
      { placement: 'facebook_feed', amount: 1_500_000 },
      { placement: 'instagram_feed', amount: 900_000 },
      { placement: 'stories', amount: 600_000 },
    ],
    expectedResults: {
      messages: { low: 150, high: 250 },
    },
    researchSummary: {
      points: ['Evening feed traffic converts strongly in Dhaka.'],
      competitorNotes: ['Competitors focus on static feed promos.'],
      assumptions: ['Response time stays under 15 minutes.'],
    },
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

describe('plans-api contracts', () => {
  describe('happy paths', () => {
    it('validates BudgetPlanDto and all response envelopes including planner queue', () => {
      const dto = BudgetPlanDtoSchema.parse(makePlanDto());
      expect(dto.version).toBe(1);
      expect(PlanResponseSchema.parse({ plan: dto }).plan.id).toBe(PLAN_ID);
      expect(LatestPlanResponseSchema.parse({ plan: null }).plan).toBeNull();
      expect(ListPlansResponseSchema.parse({ items: [dto], total: 1 }).total).toBe(1);

      const reviewed = BudgetPlanDtoSchema.parse(
        makePlanDto({
          status: 'changes_requested',
          staffApprovedByUserId: USER_ID,
          staffApprovedAt: NOW,
          clientDecision: 'changes_requested',
          clientDecidedByUserId: USER_ID,
          clientDecidedAt: NOW,
          clientComment: 'Shift more budget toward Instagram Feed.',
        }),
      );
      expect(RequestPlanChangesResponseSchema.parse({ plan: reviewed }).plan.status).toBe(
        'changes_requested',
      );

      const queue = PlannerQueueResponseSchema.parse({
        items: [
          {
            organisation: { id: ORG_ID, name: 'Kanchan Bake House' },
            campaign: {
              id: CAMPAIGN_ID,
              number: 1,
              name: 'Eid Launch',
              stage: 'plan',
              startedAt: NOW,
            },
            brief: { id: BRIEF_ID, version: 1, durationDays: 14, budget: 3_000_000 },
            plan: dto,
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
      expect(queue.items).toHaveLength(1);
      expect(queue.pagination.total).toBe(1);
    });

    it('validates query and request payloads', () => {
      expect(ListPlansQuerySchema.parse({ campaignId: CAMPAIGN_ID }).campaignId).toBe(CAMPAIGN_ID);
      expect(PlannerQueueQuerySchema.parse({ page: '2', limit: '50' })).toEqual({
        page: 2,
        limit: 50,
      });
      expect(PlannerQueueQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
      expect(GeneratePlanRequestSchema.parse({ campaignId: CAMPAIGN_ID }).campaignId).toBe(
        CAMPAIGN_ID,
      );
      expect(ApprovePlanRequestSchema.parse({})).toEqual({});
      expect(ApprovePlanRequestSchema.parse({ internalOnly: true })).toEqual({
        internalOnly: true,
      });
      expect(
        RequestPlanChangesRequestSchema.parse({ comment: '  Keep total at 30k BDT  ' }),
      ).toEqual({
        comment: 'Keep total at 30k BDT',
      });
    });
  });

  describe('edge cases', () => {
    it('accepts zero and int32 max poisha, equal expected messages, and max Unicode comments', () => {
      expect(PlanAmountPoishaSchema.parse(0)).toBe(0);
      expect(PlanAmountPoishaSchema.parse(PLAN_MAX_AMOUNT_POISHA)).toBe(PLAN_MAX_AMOUNT_POISHA);
      expect(
        PlanAllocationSchema.parse({ placement: 'facebook_feed', amount: PLAN_MAX_AMOUNT_POISHA }),
      ).toEqual({
        placement: 'facebook_feed',
        amount: PLAN_MAX_AMOUNT_POISHA,
      });
      expect(PlanExpectedMessagesSchema.parse({ low: 0, high: 0 })).toEqual({ low: 0, high: 0 });

      const zeroPlan = BudgetPlanDtoSchema.parse(
        makePlanDto({
          totalPoisha: 0,
          allocations: [{ placement: 'facebook_feed', amount: 0 }],
          expectedResults: { messages: { low: 0, high: 0 } },
        }),
      );
      expect(zeroPlan.totalPoisha).toBe(0);

      const maxPlan = BudgetPlanDtoSchema.parse(
        makePlanDto({
          totalPoisha: PLAN_MAX_AMOUNT_POISHA,
          allocations: [{ placement: 'stories', amount: PLAN_MAX_AMOUNT_POISHA }],
        }),
      );
      expect(maxPlan.totalPoisha).toBe(PLAN_MAX_AMOUNT_POISHA);

      const unicodeComment = `বাজেট কমান ${'৳'.repeat(PLAN_COMMENT_MAX_LENGTH - 11)}`;
      expect(
        RequestPlanChangesRequestSchema.parse({ comment: unicodeComment }).comment.length,
      ).toBe(PLAN_COMMENT_MAX_LENGTH);
    });
  });

  describe('error cases', () => {
    it('rejects negative, decimal, and over-int32 poisha amounts', () => {
      for (const badAmount of [-1, 10.5, PLAN_MAX_AMOUNT_POISHA + 1]) {
        expect(PlanAmountPoishaSchema.safeParse(badAmount).success).toBe(false);
        expect(
          PlanAllocationSchema.safeParse({ placement: 'facebook_feed', amount: badAmount }).success,
        ).toBe(false);
      }
    });

    it('rejects invalid allocations, placement mismatches, bad totals, and invalid ranges', () => {
      expect(BudgetPlanDtoSchema.safeParse(makePlanDto({ allocations: [] })).success).toBe(false);
      expect(
        BudgetPlanDtoSchema.safeParse(
          makePlanDto({
            allocations: [
              { placement: 'facebook_feed', amount: 1_500_000 },
              { placement: 'facebook_feed', amount: 1_500_000 },
            ],
          }),
        ).success,
      ).toBe(false);
      expect(
        BudgetPlanDtoSchema.safeParse(
          makePlanDto({
            allocations: [{ placement: 'tiktok_feed', amount: 3_000_000 }],
          }),
        ).success,
      ).toBe(false);
      expect(
        BudgetPlanDtoSchema.safeParse(
          makePlanDto({
            totalPoisha: 3_000_000,
            allocations: [{ placement: 'facebook_feed', amount: 2_999_999 }],
          }),
        ).success,
      ).toBe(false);
      expect(PlanExpectedMessagesSchema.safeParse({ low: 200, high: 150 }).success).toBe(false);
      expect(PlanExpectedMessagesSchema.safeParse({ low: -1, high: 10 }).success).toBe(false);
    });

    it('rejects blank, over-length comments and extra properties on strict requests', () => {
      expect(RequestPlanChangesRequestSchema.safeParse({ comment: '   ' }).success).toBe(false);
      expect(
        RequestPlanChangesRequestSchema.safeParse({
          comment: 'x'.repeat(PLAN_COMMENT_MAX_LENGTH + 1),
        }).success,
      ).toBe(false);
      expect(
        ApprovePlanRequestSchema.safeParse({ internalOnly: true, unexpected: true }).success,
      ).toBe(false);
    });
  });
});
