import { and, asc, count, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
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

    async findById(id: string, tx?: TransactionContext): Promise<OrganisationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisations)
        .where(eq(organisations.id, id))
        .limit(1);
      const row = rows[0];
      return row ? mapOrganisationRow(row) : null;
    },

    async listByUserId(userId: string, tx?: TransactionContext): Promise<OrganisationRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ organisation: organisations })
        .from(organisations)
        .innerJoin(organisationMembers, eq(organisations.id, organisationMembers.organisationId))
        .where(eq(organisationMembers.userId, userId))
        .orderBy(asc(organisations.createdAt), asc(organisations.id));
      return rows.map((row) => mapOrganisationRow(row.organisation));
    },

    async listAll(tx?: TransactionContext): Promise<OrganisationRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisations)
        .orderBy(asc(organisations.createdAt), asc(organisations.id));
      return rows.map(mapOrganisationRow);
    },

    async countByCreatedByUserId(userId: string, tx?: TransactionContext): Promise<number> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ total: count() })
        .from(organisations)
        .where(eq(organisations.createdByUserId, userId));
      return Number(rows[0]?.total ?? 0);
    },
  };
}

export function createDrizzleOrganisationMemberRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): OrganisationMemberRepositoryPort {
  return {
    async add(
      input: AddOrganisationMemberInput,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(organisationMembers)
        .values({
          id: generateId(),
          organisationId: input.organisationId,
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

    async findByOrganisationAndUser(
      organisationId: string,
      userId: string,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisationMembers)
        .where(
          and(
            eq(organisationMembers.organisationId, organisationId),
            eq(organisationMembers.userId, userId),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapOrganisationMemberRow(row) : null;
    },

    async listByOrganisationId(
      organisationId: string,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisationMembers)
        .where(eq(organisationMembers.organisationId, organisationId))
        .orderBy(asc(organisationMembers.createdAt), asc(organisationMembers.id));
      return rows.map(mapOrganisationMemberRow);
    },

    async listByUserId(
      userId: string,
      tx?: TransactionContext,
    ): Promise<OrganisationMemberRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(organisationMembers)
        .where(eq(organisationMembers.userId, userId))
        .orderBy(asc(organisationMembers.createdAt), asc(organisationMembers.id));
      return rows.map(mapOrganisationMemberRow);
    },
  };
}

export function createDrizzleBrandRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): BrandRepositoryPort {
  return {
    async create(input: CreateBrandInput, tx?: TransactionContext): Promise<BrandRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(brands)
        .values({
          id: generateId(),
          organisationId: input.organisationId,
          name: input.name,
        })
        .returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert brand');
      }
      return mapBrandRow(row);
    },

    async findById(id: string, tx?: TransactionContext): Promise<BrandRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor.select().from(brands).where(eq(brands.id, id)).limit(1);
      const row = rows[0];
      return row ? mapBrandRow(row) : null;
    },

    async listByOrganisationId(
      organisationId: string,
      tx?: TransactionContext,
    ): Promise<BrandRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(brands)
        .where(eq(brands.organisationId, organisationId))
        .orderBy(asc(brands.createdAt), asc(brands.id));
      return rows.map(mapBrandRow);
    },
  };
}
