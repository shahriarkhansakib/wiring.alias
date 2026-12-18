import { and, asc, count, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  AddOrganisationMemberInput,
  BrandRepositoryPort,
  CreateBrandInput,
  CreateOrganisationInput,
  OrganisationMemberRepositoryPort,
  OrganisationRepositoryPort,
} from '../domain/ports.js';
import type {
  BrandRecord,
  OrganisationMemberRecord,
  OrganisationMemberRole,
  OrganisationRecord,
} from '../domain/types.js';
import { brands, organisationMembers, organisations } from './schema.js';

function mapOrganisationRow(row: typeof organisations.$inferSelect): OrganisationRecord {
  return {
    id: row.id,
    name: row.name,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapOrganisationMemberRow(
  row: typeof organisationMembers.$inferSelect,
): OrganisationMemberRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    userId: row.userId,
    role: row.role as OrganisationMemberRole,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapBrandRow(row: typeof brands.$inferSelect): BrandRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    name: row.name,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createDrizzleOrganisationRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): OrganisationRepositoryPort {
  return {
    async create(
      input: CreateOrganisationInput,
      tx?: TransactionContext,
    ): Promise<OrganisationRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(organisations)
        .values({
          id: generateId(),
          name: input.name,
          createdByUserId: input.createdByUserId,
        })
        .returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert organisation');
      }
      return mapOrganisationRow(row);
    },

    async createWithOwner(
      input: CreateOrganisationInput,
      tx?: TransactionContext,
    ): Promise<{ organisation: OrganisationRecord; membership: OrganisationMemberRecord }> {
      const executor = resolveExecutor(db, tx);
      const orgRows = await executor
        .insert(organisations)
        .values({
          id: generateId(),
          name: input.name,
          createdByUserId: input.createdByUserId,
        })
        .returning();
      const orgRow = orgRows[0];
      if (!orgRow) {
        throw new Error('Failed to insert organisation');
      }

      const memberRows = await executor
        .insert(organisationMembers)
        .values({
          id: generateId(),
          organisationId: orgRow.id,
          userId: input.createdByUserId,
          role: 'owner',
        })
        .returning();
      const memberRow = memberRows[0];
      if (!memberRow) {
        throw new Error('Failed to insert organisation owner');
      }

      return {
        organisation: mapOrganisationRow(orgRow),
        membership: mapOrganisationMemberRow(memberRow),
      };
    },

    async countByCreatedByUserId(userId: string, tx?: TransactionContext): Promise<number> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ total: count() })
        .from(organisations)
        .where(eq(organisations.createdByUserId, userId));
      return Number(rows[0]?.total ?? 0);
    },

    async findById(
      scope: OrganisationScope,
      tx?: TransactionContext,
    ): Promise<OrganisationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisations)
        .where(eq(organisations.id, scope.organisationId))
        .limit(1);
      const row = rows[0];
      return row ? mapOrganisationRow(row) : null;
    },

    async updateName(
      scope: OrganisationScope,
      name: string,
      tx?: TransactionContext,
    ): Promise<OrganisationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .update(organisations)
        .set({ name, updatedAt: new Date() })
        .where(eq(organisations.id, scope.organisationId))
        .returning();
      const row = rows[0];
      return row ? mapOrganisationRow(row) : null;
    },

    async listByIds(
      organisationIds: readonly string[],
      tx?: TransactionContext,
    ): Promise<OrganisationRecord[]> {
      if (organisationIds.length === 0) {
        return [];
      }
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisations)
        .where(inArray(organisations.id, organisationIds))
        .orderBy(asc(organisations.createdAt), asc(organisations.id));
      return rows.map(mapOrganisationRow);
    },
  };
}

export function createDrizzleOrganisationMemberRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): OrganisationMemberRepositoryPort {
  return {
    async add(
      scope: OrganisationScope,
      input: AddOrganisationMemberInput,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(organisationMembers)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          userId: input.userId,
          role: input.role,
        })
        .returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert organisation member');
      }
      return mapOrganisationMemberRow(row);
    },

    async remove(
      scope: OrganisationScope,
      userId: string,
      tx?: TransactionContext,
    ): Promise<boolean> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .delete(organisationMembers)
        .where(
          and(
            eq(organisationMembers.organisationId, scope.organisationId),
            eq(organisationMembers.userId, userId),
          ),
        )
        .returning({ id: organisationMembers.id });
      return rows.length > 0;
    },

    async findByUser(
      scope: OrganisationScope,
      userId: string,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisationMembers)
        .where(
          and(
            eq(organisationMembers.organisationId, scope.organisationId),
            eq(organisationMembers.userId, userId),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapOrganisationMemberRow(row) : null;
    },

    async list(
      scope: OrganisationScope,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisationMembers)
        .where(eq(organisationMembers.organisationId, scope.organisationId))
        .orderBy(asc(organisationMembers.createdAt), asc(organisationMembers.id));
      return rows.map(mapOrganisationMemberRow);
    },

    async count(scope: OrganisationScope, tx?: TransactionContext): Promise<number> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ total: count() })
        .from(organisationMembers)
        .where(eq(organisationMembers.organisationId, scope.organisationId));
      return Number(rows[0]?.total ?? 0);
    },
  };
}

export function createDrizzleBrandRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): BrandRepositoryPort {
  return {
    async create(
      scope: OrganisationScope,
      input: CreateBrandInput,
      tx?: TransactionContext,
    ): Promise<BrandRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(brands)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          name: input.name,
        })
        .returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert brand');
      }
      return mapBrandRow(row);
    },

    async findById(
      scope: OrganisationScope,
      brandId: string,
      tx?: TransactionContext,
    ): Promise<BrandRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(brands)
        .where(and(eq(brands.organisationId, scope.organisationId), eq(brands.id, brandId)))
        .limit(1);
      const row = rows[0];
      return row ? mapBrandRow(row) : null;
    },

    async list(scope: OrganisationScope, tx?: TransactionContext): Promise<BrandRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(brands)
        .where(eq(brands.organisationId, scope.organisationId))
        .orderBy(asc(brands.createdAt), asc(brands.id));
      return rows.map(mapBrandRow);
    },

    async updateName(
      scope: OrganisationScope,
      brandId: string,
      name: string,
      tx?: TransactionContext,
    ): Promise<BrandRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .update(brands)
        .set({ name, updatedAt: new Date() })
        .where(and(eq(brands.organisationId, scope.organisationId), eq(brands.id, brandId)))
        .returning();
      const row = rows[0];
      return row ? mapBrandRow(row) : null;
    },

    async count(scope: OrganisationScope, tx?: TransactionContext): Promise<number> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ total: count() })
        .from(brands)
        .where(eq(brands.organisationId, scope.organisationId));
      return Number(rows[0]?.total ?? 0);
    },
  };
}
