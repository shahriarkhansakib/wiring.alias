import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { createApiApp } from '../app.js';
import { createContainer } from '../composition/container.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import { createDatabase } from './client.js';
import { assertSafeNonProductionDatabase } from './env-guard.js';
import { seedMandatoryData } from './mandatory-seeds.js';
import {
  organisationMembers,
  organisations,
  platformRoleAssignments,
  platformSecuritySettings,
  roles,
  user,
} from './schema.js';

export const E2E_PASSWORD = 'E2eTestPassword123!';

export const E2E_USERS = {
  farzana: {
    name: 'Farzana Akter',
    email: 'farzana@e2e.alias.local',
    platformRoleKey: null,
  },
  tanvir: {
    name: 'Tanvir Hasan',
    email: 'tanvir@e2e.alias.local',
    platformRoleKey: 'platform_admin',
  },
  nusrat: {
    name: 'Nusrat Jahan',
    email: 'nusrat@e2e.alias.local',
    platformRoleKey: 'super_admin',
  },
  memberOwner: {
    name: 'Member Org Owner',
    email: 'member-owner@e2e.alias.local',
    platformRoleKey: null,
  },
  member: {
    name: 'Arif Member',
    email: 'member@e2e.alias.local',
    platformRoleKey: null,
  },
} as const;

export interface E2eSeedGuardOptions {
  databaseUrl: string;
  nodeEnv: string | undefined;
  dbEnv: string | undefined;
}

/** Throws unless the target is a local, non-production database marked dev or staging. */
export function assertSafeE2eSeedDatabase(options: E2eSeedGuardOptions): void {
  assertSafeNonProductionDatabase({
    databaseUrl: options.databaseUrl,
    nodeEnv: options.nodeEnv,
    dbEnv: options.dbEnv,
    command: 'seed-e2e',
    requireLocalHost: true,
  });
}

export async function seedE2eUsers(): Promise<void> {
  const env = loadEnv({
    NODE_ENV: process.env.NODE_ENV ?? 'test',
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
    LOG_LEVEL: 'silent',
  });
  const dbEnv = process.env.ALIAS_DB_ENV ?? env.dbEnv ?? 'dev';
  assertSafeE2eSeedDatabase({
    databaseUrl: env.databaseUrl,
    nodeEnv: env.nodeEnv,
    dbEnv,
  });

  const database = createDatabase(env.databaseUrl, { queryTimeouts: 'none' });
  const container = createContainer(env, {
    rateLimitEnabled: false,
    requireEmailVerification: false,
    defaultRequirePlatformMfa: false,
    mailer: { async sendEmail() {} },
  });
  const { app } = createApiApp(container);

  try {
    await seedMandatoryData(database.db);

    await database.db
      .insert(platformSecuritySettings)
      .values({ id: 'default', requirePlatformMfa: false })
      .onConflictDoUpdate({
        target: platformSecuritySettings.id,
        set: { requirePlatformMfa: false },
      });

    for (const def of Object.values(E2E_USERS)) {
      const existing = await database.db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, def.email))
        .limit(1);

      let userId = existing[0]?.id;
      if (!userId) {
        const res = await app.request('/api/auth/sign-up/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: env.webOrigin,
          },
          body: JSON.stringify({
            name: def.name,
            email: def.email,
            password: E2E_PASSWORD,
          }),
        });
        if (!res.ok) {
          throw new Error(
            `Failed to seed E2E user ${def.email}: ${res.status} ${await res.text()}`,
          );
        }
        const created = await database.db
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, def.email))
          .limit(1);
        userId = created[0]?.id;
      }

      if (!userId) {
        throw new Error(`E2E user ${def.email} not found after sign-up`);
      }

      if (def.platformRoleKey) {
        await database.db.update(user).set({ emailVerified: true }).where(eq(user.id, userId));

        const [roleRow] = await database.db
          .select({ id: roles.id })
          .from(roles)
          .where(eq(roles.key, def.platformRoleKey))
          .limit(1);
        if (!roleRow) {
          throw new Error(`System role ${def.platformRoleKey} not seeded`);
        }

        const existingAssignment = await database.db
          .select({ id: platformRoleAssignments.id })
          .from(platformRoleAssignments)
          .where(eq(platformRoleAssignments.userId, userId))
          .limit(1);

        if (!existingAssignment[0]) {
          await database.db.insert(platformRoleAssignments).values({
            id: generateId(),
            userId,
            roleId: roleRow.id,
            roleKey: def.platformRoleKey,
            status: 'active',
            grantedReason: 'E2E test seed',
          });
        }
      }
    }

    // Ensure a dedicated organisation where `member@e2e.alias.local` is a plain `member`
    // (used by E2E tests that verify owner-only restrictions on settings/Meta).
    const [ownerRow] = await database.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, E2E_USERS.memberOwner.email))
      .limit(1);
    const [memberRow] = await database.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, E2E_USERS.member.email))
      .limit(1);

    if (ownerRow && memberRow) {
      const existingOrg = await database.db
        .select({ id: organisations.id })
        .from(organisations)
        .where(
          and(
            eq(organisations.createdByUserId, ownerRow.id),
            eq(organisations.name, 'Member Test Studio'),
          ),
        )
        .limit(1);

      let memberOrgId = existingOrg[0]?.id;
      if (!memberOrgId) {
        memberOrgId = generateId();
        await database.db.insert(organisations).values({
          id: memberOrgId,
          name: 'Member Test Studio',
          createdByUserId: ownerRow.id,
        });
        await database.db.insert(organisationMembers).values({
          id: generateId(),
          organisationId: memberOrgId,
          userId: ownerRow.id,
          role: 'owner',
        });
      }

      const existingMembership = await database.db
        .select({ id: organisationMembers.id })
        .from(organisationMembers)
        .where(
          and(
            eq(organisationMembers.organisationId, memberOrgId),
            eq(organisationMembers.userId, memberRow.id),
          ),
        )
        .limit(1);

      if (!existingMembership[0]) {
        await database.db.insert(organisationMembers).values({
          id: generateId(),
          organisationId: memberOrgId,
          userId: memberRow.id,
          role: 'member',
        });
      }
    }
  } finally {
    await container.close();
    await database.close();
  }
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  seedE2eUsers().catch((error) => {
    console.error('E2E seed failed:', error);
    process.exit(1);
  });
}
