import { describe, expect, it } from 'vitest';
import type {
  BrandRepositoryPort,
  OrganisationMemberRepositoryPort,
  OrganisationRepositoryPort,
} from '../domain/ports.js';

describe('tenancy repository compile-time OrganisationScope enforcement', () => {
  it('rejects calling scoped repository methods without a branded OrganisationScope', () => {
    const orgRepo = {} as OrganisationRepositoryPort;
    const memberRepo = {} as OrganisationMemberRepositoryPort;
    const brandRepo = {} as BrandRepositoryPort;

    const fakeScope = {
      organisationId: '01950000-0000-7000-8000-000000000001',
      actorUserId: '01950000-0000-7000-8000-000000000002',
      accessRole: 'owner' as const,
      permission: 'organisation:read' as const,
    };

    const verifyCompileTimeChecks = () => {
      // @ts-expect-error plain string id must not satisfy OrganisationScope
      void orgRepo.findById('01950000-0000-7000-8000-000000000001');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void orgRepo.updateName(fakeScope, 'Renamed');
      // @ts-expect-error missing OrganisationScope
      void memberRepo.list('01950000-0000-7000-8000-000000000001');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void memberRepo.count(fakeScope);
      // @ts-expect-error plain string id must not satisfy OrganisationScope
      void brandRepo.list('01950000-0000-7000-8000-000000000001');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void brandRepo.create(fakeScope, { name: 'Brand' });
    };

    expect(typeof verifyCompileTimeChecks).toBe('function');
  });
});
