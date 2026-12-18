import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  brands,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  user,
} from '../db/schema.js';
import type { AuthenticatedIdentity } from '../modules/authn/index.js';
import type { PlatformRoleKey } from '../modules/authz/index.js';
import { loadEnv } from '../shared/env.js';
import { NotFoundError, ValidationError } from '../shared/errors.js';
import { generateId } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import { openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

describe('organisation access check and cross-tenant isolation', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: TRUSTED_ORIGIN,
    WEB_ORIGIN: TRUSTED_ORIGIN,
    TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'true',
    LOG_LEVEL: 'silent',
  });

  const noopMailer: MailerPort = {
    async sendEmail() {},
  };

  let container: AppContainer;
  let database: TestDatabase;

  async function createUser(name: string, platformRole?: PlatformRoleKey) {
    const id = generateId();
    const email = `org-access-${id}@example.com`;
    await database.db.insert(user).values({
      id,
      name,
      email,
      emailVerified: true,
    });

    if (platformRole) {
      const role = await container.authz.authorizationRepository.findRoleByKey(platformRole);
      if (!role) {
        throw new Error(`Missing seeded role: ${platformRole}`);
      }
      await container.authz.authorizationRepository.createPlatformRoleAssignment({
        userId: id,
        roleId: role.id,
        roleKey: platformRole,
        grantedByUserId: null,
        grantedReason: 'integration test',
      });
    }

    const identity: AuthenticatedIdentity = {
      userId: id,
      sessionId: generateId(),
      email,
      name,
      emailVerified: true,
      mfaEnabled: true,
    };

    return { id, email, name, identity };
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
  });

  beforeEach(async () => {
    await database.db.delete(brands);
    await database.db.delete(organisationMembers);
    await database.db.delete(organisations);
    await database.db.delete(platformRoleAssignments);
    await database.db.delete(user);
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('lets super_admin and platform_admin see and access all organisations', async () => {
      const superAdmin = await createUser('Super Admin', 'super_admin');
      const platformAdmin = await createUser('Platform Admin', 'platform_admin');
      const clientA = await createUser('Client A');
      const clientB = await createUser('Client B');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: clientA.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: clientB.id },
      );

      for (const staff of [superAdmin, platformAdmin]) {
        const accessibleIds =
          await container.authz.authorizationEngine.findAccessibleOrganisationIds(staff.identity);
        expect(accessibleIds).toEqual([orgA.id, orgB.id]);

        const listed = await container.tenancy.organisationRepository.listByIds(accessibleIds);
        expect(listed.map((o) => o.id)).toEqual([orgA.id, orgB.id]);

        const scopeA = await container.authz.authorizationEngine.authorizeOrganisation(
          staff.identity,
          orgA.id,
          'organisation:read',
        );
        const scopeB = await container.authz.authorizationEngine.authorizeOrganisation(
          staff.identity,
          orgB.id,
          'organisation:write',
        );

        expect(scopeA.accessRole).toBe('platform_staff');
        expect((await container.tenancy.organisationRepository.findById(scopeA))?.id).toBe(orgA.id);
        expect((await container.tenancy.organisationRepository.findById(scopeB))?.id).toBe(orgB.id);
      }
    });

    it('lets a client see and touch only organisations where they are a member', async () => {
      const clientA = await createUser('Client A');
      const clientB = await createUser('Client B');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: clientA.id },
      );
      await container.tenancy.organisationRepository.createWithOwner({
        name: 'Org B',
        createdByUserId: clientB.id,
      });

      const accessibleForA =
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(clientA.identity);
      expect(accessibleForA).toEqual([orgA.id]);

      const scopeA = await container.authz.authorizationEngine.authorizeOrganisation(
        clientA.identity,
        orgA.id,
        'organisation:write',
      );
      expect(scopeA.accessRole).toBe('owner');

      const updated = await container.tenancy.organisationRepository.updateName(
        scopeA,
        'Org A Renamed',
      );
      expect(updated?.name).toBe('Org A Renamed');

      const brand = await container.tenancy.brandRepository.create(scopeA, { name: 'Brand A1' });
      expect(await container.tenancy.brandRepository.list(scopeA)).toEqual([brand]);
      expect(await container.tenancy.brandRepository.count(scopeA)).toBe(1);
    });
  });

  describe('edge cases', () => {
    it('shows both A and B to a member of both, and revokes B immediately when membership is removed', async () => {
      const clientA = await createUser('Client A');
      const clientB = await createUser('Client B');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: clientA.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: clientB.id },
      );

      const ownerScopeB = await container.authz.authorizationEngine.authorizeOrganisation(
        clientB.identity,
        orgB.id,
        'organisation:members:manage',
      );
      await container.tenancy.organisationMemberRepository.add(ownerScopeB, {
        userId: clientA.id,
        role: 'member',
      });

      expect(
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(clientA.identity),
      ).toEqual([orgA.id, orgB.id]);

      await expect(
        container.authz.authorizationEngine.authorizeOrganisation(
          clientA.identity,
          orgB.id,
          'organisation:read',
        ),
      ).resolves.toMatchObject({ organisationId: orgB.id, accessRole: 'member' });

      expect(
        await container.tenancy.organisationMemberRepository.remove(ownerScopeB, clientA.id),
      ).toBe(true);

      expect(
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(clientA.identity),
      ).toEqual([orgA.id]);

      await expect(
        container.authz.authorizationEngine.authorizeOrganisation(
          clientA.identity,
          orgB.id,
          'organisation:read',
        ),
      ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    });

    it('keeps staff access for a user who is both platform_admin and a client member', async () => {
      const dualUser = await createUser('Dual Staff Member', 'platform_admin');
      const otherClient = await createUser('Other Client');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: dualUser.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: otherClient.id },
      );

      const scopeA = await container.authz.authorizationEngine.authorizeOrganisation(
        dualUser.identity,
        orgA.id,
        'organisation:members:manage',
      );
      await container.tenancy.organisationMemberRepository.remove(scopeA, dualUser.id);

      expect(
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(dualUser.identity),
      ).toEqual([orgA.id, orgB.id]);

      const stillStaffOnA = await container.authz.authorizationEngine.authorizeOrganisation(
        dualUser.identity,
        orgA.id,
        'organisation:read',
      );
      const staffOnB = await container.authz.authorizationEngine.authorizeOrganisation(
        dualUser.identity,
        orgB.id,
        'organisation:read',
      );

      expect(stillStaffOnA.accessRole).toBe('platform_staff');
      expect(staffOnB.accessRole).toBe('platform_staff');
    });

    it('returns an empty list for a client with no organisation memberships', async () => {
      const lonelyClient = await createUser('Lonely Client');
      const otherClient = await createUser('Other Client');
      await container.tenancy.organisationRepository.createWithOwner({
        name: 'Other Org',
        createdByUserId: otherClient.id,
      });

      const accessibleIds = await container.authz.authorizationEngine.findAccessibleOrganisationIds(
        lonelyClient.identity,
      );
      expect(accessibleIds).toEqual([]);
      expect(await container.tenancy.organisationRepository.listByIds(accessibleIds)).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('prevents client A from reading, listing, updating, or counting anything of organisation B (404)', async () => {
      const clientA = await createUser('Client A');
      const clientB = await createUser('Client B');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org A', createdByUserId: clientA.id },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        { name: 'Org B', createdByUserId: clientB.id },
      );

      const scopeB = await container.authz.authorizationEngine.authorizeOrganisation(
        clientB.identity,
        orgB.id,
        'organisation:brands:write',
      );
      const brandB = await container.tenancy.brandRepository.create(scopeB, { name: 'Brand B' });

      for (const permission of [
        'organisation:read',
        'organisation:write',
        'organisation:members:read',
        'organisation:members:manage',
        'organisation:brands:read',
        'organisation:brands:write',
      ] as const) {
        await expect(
          container.authz.authorizationEngine.authorizeOrganisation(
            clientA.identity,
            orgB.id,
            permission,
          ),
        ).rejects.toSatisfy((error: unknown) => {
          return error instanceof NotFoundError && error.statusCode === 404;
        });
      }

      // Even with a valid scope for Org A, Org B's brand cannot be read or updated.
      const scopeA = await container.authz.authorizationEngine.authorizeOrganisation(
        clientA.identity,
        orgA.id,
        'organisation:brands:write',
      );
      expect(await container.tenancy.brandRepository.findById(scopeA, brandB.id)).toBeNull();
      expect(
        await container.tenancy.brandRepository.updateName(scopeA, brandB.id, 'Hijacked'),
      ).toBeNull();
      expect(await container.tenancy.brandRepository.list(scopeA)).toEqual([]);
      expect(await container.tenancy.brandRepository.count(scopeA)).toBe(0);
    });

    it('returns 404 for guessed UUIDs and 400 for malformed organisation ids, never 500', async () => {
      const client = await createUser('Client');
      const staff = await createUser('Staff', 'platform_admin');
      const guessedUuid = generateId();

      for (const actor of [client, staff]) {
        await expect(
          container.authz.authorizationEngine.authorizeOrganisation(
            actor.identity,
            guessedUuid,
            'organisation:read',
          ),
        ).rejects.toSatisfy((error: unknown) => {
          return error instanceof NotFoundError && error.statusCode === 404;
        });

        for (const malformed of ['', 'not-a-uuid', '123', '../etc/passwd']) {
          await expect(
            container.authz.authorizationEngine.authorizeOrganisation(
              actor.identity,
              malformed,
              'organisation:read',
            ),
          ).rejects.toSatisfy((error: unknown) => {
            return error instanceof ValidationError && error.statusCode === 400;
          });
        }
      }
    });
  });
});
