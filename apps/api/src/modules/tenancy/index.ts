import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  BrandRepositoryPort,
  OrganisationMemberRepositoryPort,
  OrganisationRepositoryPort,
} from './domain/ports.js';
import {
  createDrizzleBrandRepository,
  createDrizzleOrganisationMemberRepository,
  createDrizzleOrganisationRepository,
} from './infrastructure/tenancy-repository.js';

export {
  type CreateOrganisationUseCaseInput,
  createTenancyUseCases,
  DEFAULT_ORGANISATION_CREATE_RATE_LIMIT,
  type GetOrganisationUseCaseInput,
  type ListOrganisationsUseCaseInput,
  type RenameOrganisationUseCaseInput,
  type TenancyUseCases,
} from './application/organisations.js';
export type {
  AddOrganisationMemberInput,
  BrandRepositoryPort,
  CreateBrandInput,
  CreateOrganisationInput,
  OrganisationMemberRepositoryPort,
  OrganisationRepositoryPort,
} from './domain/ports.js';
export type {
  BrandRecord,
  OrganisationMemberRecord,
  OrganisationMemberRole,
  OrganisationRecord,
} from './domain/types.js';
export { createTenancyRouter } from './http/routes.js';

export interface TenancyInfrastructure {
  organisationRepository: OrganisationRepositoryPort;
  organisationMemberRepository: OrganisationMemberRepositoryPort;
  brandRepository: BrandRepositoryPort;
}

export function createTenancyInfrastructure(
  db: NodePgDatabase<Record<string, unknown>>,
): TenancyInfrastructure {
  return {
    organisationRepository: createDrizzleOrganisationRepository(db),
    organisationMemberRepository: createDrizzleOrganisationMemberRepository(db),
    brandRepository: createDrizzleBrandRepository(db),
  };
}
