import { describe, expect, it } from 'vitest';
import type { PlanRepositoryPort } from '../domain/ports.js';
import { CLIENT_VISIBLE_PLAN_STATUSES, isClientVisiblePlanStatus } from '../domain/types.js';

describe('plans repository OrganisationScope enforcement and Q1 visibility', () => {
  describe('happy paths', () => {
    it('classifies Q1 client-visible statuses as client_review, changes_requested, and approved', () => {
      expect(CLIENT_VISIBLE_PLAN_STATUSES).toEqual([
        'client_review',
        'changes_requested',
        'approved',
      ]);
      expect(isClientVisiblePlanStatus('client_review')).toBe(true);
      expect(isClientVisiblePlanStatus('changes_requested')).toBe(true);
      expect(isClientVisiblePlanStatus('approved')).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('excludes draft and staff_review from Q1 client visibility', () => {
      expect(isClientVisiblePlanStatus('draft')).toBe(false);
      expect(isClientVisiblePlanStatus('staff_review')).toBe(false);
    });
  });

  describe('error cases', () => {
    it('rejects calling organisation-scoped methods without a branded OrganisationScope', () => {
      const planRepo = {} as PlanRepositoryPort;
      const fakeScope = {
        organisationId: '01950000-0000-7000-8000-000000000001',
        actorUserId: '01950000-0000-7000-8000-000000000002',
        accessRole: 'owner' as const,
        permission: 'organisation:plans:read' as const,
      };

      const verifyCompileTimeChecks = () => {
        // @ts-expect-error plain string id must not satisfy OrganisationScope
        void planRepo.listByCampaign('01950000-0000-7000-8000-000000000001', 'campaign-1');
        // @ts-expect-error forged object without brand symbol must not satisfy OrganisationScope
        void planRepo.findLatestByCampaign(fakeScope, 'campaign-1');
        // @ts-expect-error forged object without brand symbol must not satisfy OrganisationScope
        void planRepo.findById(fakeScope, 'plan-1');
      };

      expect(typeof verifyCompileTimeChecks).toBe('function');
    });
  });
});
