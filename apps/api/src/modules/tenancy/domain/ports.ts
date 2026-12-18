import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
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
  userId: string;
  role: OrganisationMemberRole;
}

export interface CreateBrandInput {
  name: string;
}

export interface OrganisationRepositoryPort {
  create(input: CreateOrganisationInput, tx?: TransactionContext): Promise<OrganisationRecord>;
  createWithOwner(
    input: CreateOrganisationInput,
    tx?: TransactionContext,
  ): Promise<{ organisation: OrganisationRecord; membership: OrganisationMemberRecord }>;
  countByCreatedByUserId(userId: string, tx?: TransactionContext): Promise<number>;
  findById(scope: OrganisationScope, tx?: TransactionContext): Promise<OrganisationRecord | null>;
  updateName(
    scope: OrganisationScope,
    name: string,
    tx?: TransactionContext,
  ): Promise<OrganisationRecord | null>;
  listByIds(
    organisationIds: readonly string[],
    tx?: TransactionContext,
  ): Promise<OrganisationRecord[]>;
}

export interface OrganisationMemberRepositoryPort {
  add(
    scope: OrganisationScope,
    input: AddOrganisationMemberInput,
    tx?: TransactionContext,
  ): Promise<OrganisationMemberRecord>;
  remove(scope: OrganisationScope, userId: string, tx?: TransactionContext): Promise<boolean>;
  findByUser(
    scope: OrganisationScope,
    userId: string,
    tx?: TransactionContext,
  ): Promise<OrganisationMemberRecord | null>;
  list(scope: OrganisationScope, tx?: TransactionContext): Promise<OrganisationMemberRecord[]>;
  count(scope: OrganisationScope, tx?: TransactionContext): Promise<number>;
}

export interface BrandRepositoryPort {
  create(
    scope: OrganisationScope,
    input: CreateBrandInput,
    tx?: TransactionContext,
  ): Promise<BrandRecord>;
  findById(
    scope: OrganisationScope,
    brandId: string,
    tx?: TransactionContext,
  ): Promise<BrandRecord | null>;
  list(scope: OrganisationScope, tx?: TransactionContext): Promise<BrandRecord[]>;
  updateName(
    scope: OrganisationScope,
    brandId: string,
    name: string,
    tx?: TransactionContext,
  ): Promise<BrandRecord | null>;
  count(scope: OrganisationScope, tx?: TransactionContext): Promise<number>;
}
