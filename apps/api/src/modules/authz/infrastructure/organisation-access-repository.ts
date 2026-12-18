import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import { organisationMembers, organisations } from '../../tenancy/infrastructure/schema.js';
import type { OrganisationAccessReaderPort } from '../domain/ports.js';

export function createDrizzleOrganisationAccessReader(
  db: NodePgDatabase<Record<string, unknown>>,
): OrganisationAccessReaderPort {
  return {
    async organisationExists(organisationId: string, tx?: TransactionContext): Promise<boolean> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.id, organisationId))
        .limit(1);
      return rows.length > 0;
    },

    async findMembershipRole(
      organisationId: string,
      userId: string,
      tx?: TransactionContext,
    ): Promise<'owner' | 'member' | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ role: organisationMembers.role })
        .from(organisationMembers)
        .where(
          and(
            eq(organisationMembers.organisationId, organisationId),
            eq(organisationMembers.userId, userId),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? (row.role as 'owner' | 'member') : null;
    },

    async listAllOrganisationIds(tx?: TransactionContext): Promise<string[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ id: organisations.id })
        .from(organisations)
        .orderBy(asc(organisations.createdAt), asc(organisations.id));
      return rows.map((row) => row.id);
    },

    async listMemberOrganisationIds(userId: string, tx?: TransactionContext): Promise<string[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select({ id: organisations.id })
        .from(organisations)
        .innerJoin(organisationMembers, eq(organisations.id, organisationMembers.organisationId))
        .where(eq(organisationMembers.userId, userId))
        .orderBy(asc(organisations.createdAt), asc(organisations.id));
      return rows.map((row) => row.id);
    },
  };
}
