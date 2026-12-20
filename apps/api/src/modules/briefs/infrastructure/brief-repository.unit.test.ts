import { describe, expect, it } from 'vitest';
import type { BriefRepositoryPort } from '../domain/ports.js';
import { CLIENT_VISIBLE_BRIEF_STATUSES, isClientVisibleBriefStatus } from '../domain/types.js';

describe('briefs repository compile-time OrganisationScope enforcement and Q1 visibility', () => {
  it('rejects calling organisation-scoped methods without a branded OrganisationScope', () => {
    const briefRepo = {} as BriefRepositoryPort;

    const fakeScope = {
      organisationId: '01950000-0000-7000-8000-000000000001',
      actorUserId: '01950000-0000-7000-8000-000000000002',
      accessRole: 'owner' as const,
      permission: 'organisation:briefs:read' as const,
    };

    const verifyCompileTimeChecks = () => {
      // @ts-expect-error plain string id must not satisfy OrganisationScope
      void briefRepo.listByCampaign('01950000-0000-7000-8000-000000000001', 'campaign-1');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void briefRepo.findLatestByCampaign(fakeScope, 'campaign-1');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void briefRepo.findById(fakeScope, 'brief-1');
    };

    expect(typeof verifyCompileTimeChecks).toBe('function');
  });

  it('classifies Q1 client-visible statuses strictly as client_review, changes_requested, and approved', () => {
    expect(CLIENT_VISIBLE_BRIEF_STATUSES).toEqual([
      'client_review',
      'changes_requested',
      'approved',
    ]);
    expect(isClientVisibleBriefStatus('draft')).toBe(false);
    expect(isClientVisibleBriefStatus('staff_review')).toBe(false);
    expect(isClientVisibleBriefStatus('client_review')).toBe(true);
    expect(isClientVisibleBriefStatus('changes_requested')).toBe(true);
    expect(isClientVisibleBriefStatus('approved')).toBe(true);
  });
});
