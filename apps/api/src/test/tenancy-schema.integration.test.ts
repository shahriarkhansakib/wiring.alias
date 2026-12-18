import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppContainer, createContainer } from '../composition/container.js';
import { databaseErrorCode } from '../db/connection-error.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { brands, organisationMembers, organisations, roles, user } from '../db/schema.js';
import type { AuthenticatedIdentity } from '../modules/authn/index.js';
import type { OrganisationPermission, OrganisationScope } from '../modules/authz/index.js';
import { loadEnv } from '../shared/env.js';
import { generateId, isUuidV7 } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import type { TransactionContext } from '../shared/unit-of-work.js';
import { openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

describe('tenancy schema and repositories against PostgreSQL', () => {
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

  async function insertUser(name = 'Test User'): Promise<{
    id: string;
    email: string;
    name: string;
    identity: AuthenticatedIdentity;
  }> {
    const id = generateId();
    const email = `tenancy-${id}@example.com`;
    await database.db.insert(user).values({
      id,
      name,
      email,
      emailVerified: true,
    });
    return {
      id,
      email,
      name,
      identity: {
        userId: id,
        sessionId: generateId(),
        email,
        name,
        emailVerified: true,
        mfaEnabled: false,
      },
    };
  }

  function scopeFor(
    identity: AuthenticatedIdentity,
    organisationId: string,
    permission: OrganisationPermission = 'organisation:write',
    tx?: TransactionContext,
  ): Promise<OrganisationScope> {
    return container.authz.authorizationEngine.authorizeOrganisation(
      identity,
      organisationId,
      permission,
      tx,
    );
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
  });

  beforeEach(async () => {
    // Delete children before parents because foreign keys use on delete restrict.
    await database.db.delete(brands);
    await database.db.delete(organisationMembers);
    await database.db.delete(organisations);
    await database.db.delete(user);
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('creates an organisation, adds an owner and member, adds a brand, and reads each back', async () => {
      const ownerUser = await insertUser('Owner User');
      const memberUser = await insertUser('Member User');

      const { organisation: org, membership: ownerMembership } =
        await container.tenancy.organisationRepository.createWithOwner({
          name: 'Kanchan Bake House',
          createdByUserId: ownerUser.id,
        });

      expect(isUuidV7(org.id)).toBe(true);
      expect(org.name).toBe('Kanchan Bake House');
      expect(org.createdByUserId).toBe(ownerUser.id);
      expect(org.createdAt).toBeInstanceOf(Date);
      expect(org.updatedAt).toBeInstanceOf(Date);
      expect(isUuidV7(ownerMembership.id)).toBe(true);
      expect(ownerMembership.role).toBe('owner');

      const ownerScope = await scopeFor(ownerUser.identity, org.id);

      const memberMembership = await container.tenancy.organisationMemberRepository.add(
        ownerScope,
        {
          userId: memberUser.id,
          role: 'member',
        },
      );
      expect(memberMembership.role).toBe('member');

      const brand = await container.tenancy.brandRepository.create(ownerScope, {
        name: 'Kanchan Patisserie',
      });

      expect(isUuidV7(brand.id)).toBe(true);
      expect(brand.organisationId).toBe(org.id);
      expect(brand.name).toBe('Kanchan Patisserie');

      expect(await container.tenancy.organisationRepository.findById(ownerScope)).toEqual(org);
      const accessibleForOwner =
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(ownerUser.identity);
      expect(await container.tenancy.organisationRepository.listByIds(accessibleForOwner)).toEqual([
        org,
      ]);
      const accessibleForMember =
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(
          memberUser.identity,
        );
      expect(await container.tenancy.organisationRepository.listByIds(accessibleForMember)).toEqual(
        [org],
      );
      expect(
        await container.tenancy.organisationRepository.countByCreatedByUserId(ownerUser.id),
      ).toBe(1);
      expect(
        await container.tenancy.organisationRepository.countByCreatedByUserId(memberUser.id),
      ).toBe(0);

      expect(
        await container.tenancy.organisationMemberRepository.findByUser(ownerScope, ownerUser.id),
      ).toEqual(ownerMembership);
      expect(await container.tenancy.organisationMemberRepository.list(ownerScope)).toEqual([
        ownerMembership,
        memberMembership,
      ]);
      expect(await container.tenancy.organisationMemberRepository.count(ownerScope)).toBe(2);

      expect(await container.tenancy.brandRepository.findById(ownerScope, brand.id)).toEqual(brand);
      expect(await container.tenancy.brandRepository.list(ownerScope)).toEqual([brand]);
      expect(await container.tenancy.brandRepository.count(ownerScope)).toBe(1);
    });

    it('rolls back organisation, membership, and brand together when a transaction fails', async () => {
      const ownerUser = await insertUser('Tx User');

      await expect(
        container.database.unitOfWork.runInTransaction(async (tx) => {
          const { organisation: org } =
            await container.tenancy.organisationRepository.createWithOwner(
              { name: 'Rolled Back Org', createdByUserId: ownerUser.id },
              tx,
            );
          const scope = await scopeFor(ownerUser.identity, org.id, 'organisation:write', tx);
          await container.tenancy.brandRepository.create(scope, { name: 'Rolled Back Brand' }, tx);
          throw new Error('force rollback');
        }),
      ).rejects.toThrow('force rollback');

      expect(
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(ownerUser.identity),
      ).toEqual([]);
      expect(
        await container.tenancy.organisationRepository.countByCreatedByUserId(ownerUser.id),
      ).toBe(0);
    });

    it('coexists with mandatory B1 seeded roles after migration', async () => {
      const seededRoles = await database.db.select().from(roles);
      expect(seededRoles.map((r) => r.key).sort()).toEqual(['platform_admin', 'super_admin']);
    });
  });

  describe('edge cases', () => {
    it('rejects adding the same user twice to one organisation', async () => {
      const ownerUser = await insertUser('Duplicate Member');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Unique Member Org',
        createdByUserId: ownerUser.id,
      });
      const scope = await scopeFor(ownerUser.identity, org.id);

      let caught: unknown;
      try {
        await container.tenancy.organisationMemberRepository.add(scope, {
          userId: ownerUser.id,
          role: 'member',
        });
      } catch (error) {
        caught = error;
      }

      expect(databaseErrorCode(caught)).toBe('23505');
    });

    it('stores and reads back Unicode and very long organisation and brand names verbatim', async () => {
      const ownerUser = await insertUser('Unicode User');
      const longOrgName = `কাঞ্চন বেক হাউস 🥐 ${'x'.repeat(500)}`;
      const longBrandName = `ঢাকা ফ্যাশন ✨ ${'y'.repeat(500)}`;

      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: longOrgName,
        createdByUserId: ownerUser.id,
      });
      const scope = await scopeFor(ownerUser.identity, org.id);
      const brand = await container.tenancy.brandRepository.create(scope, {
        name: longBrandName,
      });

      expect((await container.tenancy.organisationRepository.findById(scope))?.name).toBe(
        longOrgName,
      );
      expect((await container.tenancy.brandRepository.findById(scope, brand.id))?.name).toBe(
        longBrandName,
      );
    });

    it('allows two organisations with the same name and distinct ids', async () => {
      const ownerUser = await insertUser('Same Name Owner');

      const first = await container.tenancy.organisationRepository.create({
        name: 'Dhaka Studio',
        createdByUserId: ownerUser.id,
      });
      const second = await container.tenancy.organisationRepository.create({
        name: 'Dhaka Studio',
        createdByUserId: ownerUser.id,
      });

      expect(first.id).not.toBe(second.id);
      expect(first.name).toBe(second.name);
      expect(
        await container.tenancy.organisationRepository.countByCreatedByUserId(ownerUser.id),
      ).toBe(2);
    });

    it('supports one user belonging to multiple organisations with different roles', async () => {
      const userA = await insertUser('Multi Org User');
      const userB = await insertUser('Other Owner');

      const { organisation: orgA } = await container.tenancy.organisationRepository.createWithOwner(
        {
          name: 'Org A',
          createdByUserId: userA.id,
        },
      );
      const { organisation: orgB } = await container.tenancy.organisationRepository.createWithOwner(
        {
          name: 'Org B',
          createdByUserId: userB.id,
        },
      );

      const scopeB = await scopeFor(userB.identity, orgB.id);
      await container.tenancy.organisationMemberRepository.add(scopeB, {
        userId: userA.id,
        role: 'member',
      });

      const accessibleForA =
        await container.authz.authorizationEngine.findAccessibleOrganisationIds(userA.identity);
      expect(accessibleForA).toEqual([orgA.id, orgB.id]);

      const scopeAForUserA = await scopeFor(userA.identity, orgA.id, 'organisation:read');
      const scopeBForUserA = await scopeFor(userA.identity, orgB.id, 'organisation:read');
      expect(scopeAForUserA.accessRole).toBe('owner');
      expect(scopeBForUserA.accessRole).toBe('member');
    });

    it('returns null or empty arrays for non-existent brand, member, or empty id lists', async () => {
      const ownerUser = await insertUser('Empty Query Owner');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Empty Query Org',
        createdByUserId: ownerUser.id,
      });
      const scope = await scopeFor(ownerUser.identity, org.id);
      const missingId = generateId();

      expect(await container.tenancy.organisationRepository.listByIds([])).toEqual([]);
      expect(await container.tenancy.organisationRepository.listByIds([missingId])).toEqual([]);
      expect(await container.tenancy.organisationRepository.countByCreatedByUserId(missingId)).toBe(
        0,
      );
      expect(
        await container.tenancy.organisationMemberRepository.findByUser(scope, missingId),
      ).toBeNull();
      expect(await container.tenancy.brandRepository.findById(scope, missingId)).toBeNull();
      expect(await container.tenancy.brandRepository.list(scope)).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('rejects a foreign key to a missing user on organisations and organisation_members', async () => {
      const missingUserId = generateId();
      const realUser = await insertUser('Real User');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Valid Org',
        createdByUserId: realUser.id,
      });
      const scope = await scopeFor(realUser.identity, org.id);

      let orgError: unknown;
      try {
        await container.tenancy.organisationRepository.create({
          name: 'Orphan Org',
          createdByUserId: missingUserId,
        });
      } catch (error) {
        orgError = error;
      }
      expect(databaseErrorCode(orgError)).toBe('23503');

      let memberError: unknown;
      try {
        await container.tenancy.organisationMemberRepository.add(scope, {
          userId: missingUserId,
          role: 'member',
        });
      } catch (error) {
        memberError = error;
      }
      expect(databaseErrorCode(memberError)).toBe('23503');
    });

    it('rejects a foreign key to a missing organisation on organisation_members and brands', async () => {
      const realUser = await insertUser('Real User');
      const missingOrgId = generateId();

      let memberError: unknown;
      try {
        await database.db.insert(organisationMembers).values({
          id: generateId(),
          organisationId: missingOrgId,
          userId: realUser.id,
          role: 'owner',
        });
      } catch (error) {
        memberError = error;
      }
      expect(databaseErrorCode(memberError)).toBe('23503');

      let brandError: unknown;
      try {
        await database.db.insert(brands).values({
          id: generateId(),
          organisationId: missingOrgId,
          name: 'Orphan Brand',
        });
      } catch (error) {
        brandError = error;
      }
      expect(databaseErrorCode(brandError)).toBe('23503');
    });

    it('blocks deleting a user who created or belongs to an organisation (on delete restrict)', async () => {
      const ownerUser = await insertUser('Restricted User');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Protected Org',
        createdByUserId: ownerUser.id,
      });
      const scope = await scopeFor(ownerUser.identity, org.id);

      let deleteError: unknown;
      try {
        await database.db.delete(user).where(eq(user.id, ownerUser.id));
      } catch (error) {
        deleteError = error;
      }

      expect(databaseErrorCode(deleteError)).toBe('23001');
      expect(await container.tenancy.organisationRepository.findById(scope)).toEqual(org);
    });

    it('blocks deleting an organisation that still has members or brands (on delete restrict)', async () => {
      const ownerUser = await insertUser('Org Owner');
      const { organisation: org } = await container.tenancy.organisationRepository.createWithOwner({
        name: 'Non-Empty Org',
        createdByUserId: ownerUser.id,
      });
      const scope = await scopeFor(ownerUser.identity, org.id);
      await container.tenancy.brandRepository.create(scope, {
        name: 'Attached Brand',
      });

      let deleteError: unknown;
      try {
        await database.db.delete(organisations).where(eq(organisations.id, org.id));
      } catch (error) {
        deleteError = error;
      }

      expect(databaseErrorCode(deleteError)).toBe('23001');
    });

    it('rejects an invalid membership role via database check constraint', async () => {
      const ownerUser = await insertUser('Role Check User');
      const org = await container.tenancy.organisationRepository.create({
        name: 'Role Check Org',
        createdByUserId: ownerUser.id,
      });

      let roleError: unknown;
      try {
        await database.db.insert(organisationMembers).values({
          id: generateId(),
          organisationId: org.id,
          userId: ownerUser.id,
          role: 'admin',
        });
      } catch (error) {
        roleError = error;
      }

      expect(databaseErrorCode(roleError)).toBe('23514');
    });
  });
});
