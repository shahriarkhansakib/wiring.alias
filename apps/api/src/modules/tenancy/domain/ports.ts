import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type {
  BrandRecord,
  OrganisationMemberRecord,
  OrganisationMemberRole,
  OrganisationRecord,
} from './types.js';

export interface CreateOrganisationInput {
  name: string;
  createdByUserId: string;
}

export interface AddOrganisationMemberInput {
  organisationId: string;
  userId: string;
  role: OrganisationMemberRole;
}

export interface CreateBrandInput {
  organisationId: string;
  name: string;
}

export interface OrganisationRepositoryPort {
  create(input: CreateOrganisationInput, tx?: TransactionContext): Promise<OrganisationRecord>;
  findById(id: string, tx?: TransactionContext): Promise<OrganisationRecord | null>;
  listByUserId(userId: string, tx?: TransactionContext): Promise<OrganisationRecord[]>;
  listAll(tx?: TransactionContext): Promise<OrganisationRecord[]>;
  countByCreatedByUserId(userId: string, tx?: TransactionContext): Promise<number>;
}

export interface OrganisationMemberRepositoryPort {
  add(
    input: AddOrganisationMemberInput,
    tx?: TransactionContext,
  ): Promise<OrganisationMemberRecord>;
  findByOrganisationAndUser(
    organisationId: string,
    userId: string,
    tx?: TransactionContext,
  ): Promise<OrganisationMemberRecord | null>;
  listByOrganisationId(
    organisationId: string,
    tx?: TransactionContext,
  ): Promise<OrganisationMemberRecord[]>;
  listByUserId(userId: string, tx?: TransactionContext): Promise<OrganisationMemberRecord[]>;
}

export interface BrandRepositoryPort {
  create(input: CreateBrandInput, tx?: TransactionContext): Promise<BrandRecord>;
  findById(id: string, tx?: TransactionContext): Promise<BrandRecord | null>;
  listByOrganisationId(organisationId: string, tx?: TransactionContext): Promise<BrandRecord[]>;
}
