import { describe, expect, it } from 'vitest';
import type { ClientFactsRepositoryPort, KnowledgeFactsRepositoryPort } from '../domain/ports.js';

describe('facts repository compile-time OrganisationScope enforcement', () => {
  it('rejects calling organisation-scoped methods without a branded OrganisationScope', () => {
    const clientFactsRepo = {} as ClientFactsRepositoryPort;
    const knowledgeFactsRepo = {} as KnowledgeFactsRepositoryPort;

    const fakeScope = {
      organisationId: '01950000-0000-7000-8000-000000000001',
      actorUserId: '01950000-0000-7000-8000-000000000002',
      accessRole: 'platform_staff' as const,
      permission: 'organisation:facts:write' as const,
    };

    const verifyCompileTimeChecks = () => {
      // @ts-expect-error plain string id must not satisfy OrganisationScope
      void clientFactsRepo.findByOrganisation('01950000-0000-7000-8000-000000000001');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void clientFactsRepo.mergeData(fakeScope, { website: 'https://example.com' });
      // @ts-expect-error missing OrganisationScope
      void knowledgeFactsRepo.listByOrganisation('01950000-0000-7000-8000-000000000001');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void knowledgeFactsRepo.create(fakeScope, { statement: 'Fact', source: 'chat' });
    };

    expect(typeof verifyCompileTimeChecks).toBe('function');
  });
});
