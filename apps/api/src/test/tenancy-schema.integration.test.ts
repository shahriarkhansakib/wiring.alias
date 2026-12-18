import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppContainer, createContainer } from '../composition/container.js';
import { databaseErrorCode } from '../db/connection-error.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { brands, organisationMembers, organisations, roles, user } from '../db/schema.js';
import { loadEnv } from '../shared/env.js';
import { generateId, isUuidV7 } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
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

  async function insertUser(name = 'Test User') {
    const id = generateId();
    const email = `tenancy-${id}@example.com`;
    await database.db.insert(user).values({
      id,
      name,
      email,
      emailVerified: true,
    });
    return { id, email, name };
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

      const org = await container.tenancy.organisationRepository.create({
        name: 'Kanchan Bake House',
        createdByUserId: ownerUser.id,
      });

      expect(isUuidV7(org.id)).toBe(true);
      expect(org.name).toBe('Kanchan Bake House');
      expect(org.createdByUserId).toBe(ownerUser.id);
      expect(org.createdAt).toBeInstanceOf(Date);
      expect(org.updatedAt).toBeInstanceOf(Date);

      const ownerMembership = await container.tenancy.organisationMemberRepository.add({
        organisationId: org.id,
        userId: ownerUser.id,
        role: 'owner',
      });
      const memberMembership = await container.tenancy.organisationMemberRepository.add({
        organisationId: org.id,
        userId: memberUser.id,
        role: 'member',
      });

      expect(isUuidV7(ownerMembership.id)).toBe(true);
      expect(ownerMembership.role).toBe('owner');
      expect(memberMembership.role).toBe('member');

      const brand = await container.tenancy.brandRepository.create({
        organisationId: org.id,
        name: 'Kanchan Patisserie',
      });

      expect(isUuidV7(brand.id)).toBe(true);
      expect(brand.organisationId).toBe(org.id);
      expect(brand.name).toBe('Kanchan Patisserie');

      expect(await container.tenancy.organisationRepository.findById(org.id)).toEqual(org);
      expect(await container.tenancy.organisationRepository.listAll()).toEqual([org]);
      expect(await container.tenancy.organisationRepository.listByUserId(ownerUser.id)).toEqual([
        org,
      ]);
      expect(await container.tenancy.organisationRepository.listByUserId(memberUser.id)).toEqual([
        org,
      ]);
      expect(
        await container.tenancy.organisationRepository.countByCreatedByUserId(ownerUser.id),
      ).toBe(1);
      expect(
        await container.tenancy.organisationRepository.countByCreatedByUserId(memberUser.id),
      ).toBe(0);

      expect(
        await container.tenancy.organisationMemberRepository.findByOrganisationAndUser(
          org.id,
          ownerUser.id,
        ),
      ).toEqual(ownerMembership);
      expect(
        await container.tenancy.organisationMemberRepository.listByOrganisationId(org.id),
      ).toEqual([ownerMembership, memberMembership]);
      expect(
        await container.tenancy.organisationMemberRepository.listByUserId(memberUser.id),
      ).toEqual([memberMembership]);

      expect(await container.tenancy.brandRepository.findById(brand.id)).toEqual(brand);
      expect(await container.tenancy.brandRepository.listByOrganisationId(org.id)).toEqual([brand]);
    });

    it('rolls back organisation, membership, and brand together when a transaction fails', async () => {
      const ownerUser = await insertUser('Tx User');

      await expect(
        container.database.unitOfWork.runInTransaction(async (tx) => {
          const org = await container.tenancy.organisationRepository.create(
            { name: 'Rolled Back Org', createdByUserId: ownerUser.id },
            tx,
          );
          await container.tenancy.organisationMemberRepository.add(
            { organisationId: org.id, userId: ownerUser.id, role: 'owner' },
            tx,
          );
          await container.tenancy.brandRepository.create(
            { organisationId: org.id, name: 'Rolled Back Brand' },
            tx,
          );
          throw new Error('force rollback');
        }),
      ).rejects.toThrow('force rollback');

      expect(await container.tenancy.organisationRepository.listAll()).toEqual([]);
      expect(
        await container.tenancy.organisationMemberRepository.listByUserId(ownerUser.id),
      ).toEqual([]);
    });

    it('coexists with mandatory B1 seeded roles after migration', async () => {
      const seededRoles = await database.db.select().from(roles);
      expect(seededRoles.map((r) => r.key).sort()).toEqual(['platform_admin', 'super_admin']);
    });
  });

  describe('edge cases', () => {
    it('rejects adding the same user twice to one organisation', async () => {
      const ownerUser = await insertUser('Duplicate Member');
      const org = await container.tenancy.organisationRepository.create({
        name: 'Unique Member Org',
        createdByUserId: ownerUser.id,
      });
      await container.tenancy.organisationMemberRepository.add({
        organisationId: org.id,
        userId: ownerUser.id,
        role: 'owner',
      });

      let caught: unknown;
      try {
        await container.tenancy.organisationMemberRepository.add({
          organisationId: org.id,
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

      const org = await container.tenancy.organisationRepository.create({
        name: longOrgName,
        createdByUserId: ownerUser.id,
      });
      const brand = await container.tenancy.brandRepository.create({
        organisationId: org.id,
        name: longBrandName,
      });

      expect((await container.tenancy.organisationRepository.findById(org.id))?.name).toBe(
        longOrgName,
      );
      expect((await container.tenancy.brandRepository.findById(brand.id))?.name).toBe(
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

      const orgA = await container.tenancy.organisationRepository.create({
        name: 'Org A',
        createdByUserId: userA.id,
      });
      const orgB = await container.tenancy.organisationRepository.create({
        name: 'Org B',
        createdByUserId: userB.id,
      });

      await container.tenancy.organisationMemberRepository.add({
        organisationId: orgA.id,
        userId: userA.id,
        role: 'owner',
      });
      await container.tenancy.organisationMemberRepository.add({
        organisationId: orgB.id,
        userId: userA.id,
        role: 'member',
      });

      const orgsForA = await container.tenancy.organisationRepository.listByUserId(userA.id);
      expect(orgsForA.map((o) => o.id)).toEqual([orgA.id, orgB.id]);

      const membershipsForA = await container.tenancy.organisationMemberRepository.listByUserId(
        userA.id,
      );
      expect(membershipsForA.map((m) => ({ orgId: m.organisationId, role: m.role }))).toEqual([
        { orgId: orgA.id, role: 'owner' },
        { orgId: orgB.id, role: 'member' },
      ]);
    });

    it('returns null or empty arrays for non-existent ids', async () => {
      const missingId = generateId();

      expect(await container.tenancy.organisationRepository.findById(missingId)).toBeNull();
      expect(await container.tenancy.organisationRepository.listByUserId(missingId)).toEqual([]);
      expect(await container.tenancy.organisationRepository.countByCreatedByUserId(missingId)).toBe(
        0,
      );
      expect(
        await container.tenancy.organisationMemberRepository.findByOrganisationAndUser(
          missingId,
          missingId,
        ),
      ).toBeNull();
      expect(
        await container.tenancy.organisationMemberRepository.listByOrganisationId(missingId),
      ).toEqual([]);
      expect(await container.tenancy.brandRepository.findById(missingId)).toBeNull();
      expect(await container.tenancy.brandRepository.listByOrganisationId(missingId)).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('rejects a foreign key to a missing user on organisations and organisation_members', async () => {
      const missingUserId = generateId();
      const realUser = await insertUser('Real User');
      const org = await container.tenancy.organisationRepository.create({
        name: 'Valid Org',
        createdByUserId: realUser.id,
      });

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
        await container.tenancy.organisationMemberRepository.add({
          organisationId: org.id,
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
        await container.tenancy.organisationMemberRepository.add({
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
        await container.tenancy.brandRepository.create({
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
      const org = await container.tenancy.organisationRepository.create({
        name: 'Protected Org',
        createdByUserId: ownerUser.id,
      });
      await container.tenancy.organisationMemberRepository.add({
        organisationId: org.id,
        userId: ownerUser.id,
        role: 'owner',
      });

      let deleteError: unknown;
      try {
        await database.db.delete(user).where(eq(user.id, ownerUser.id));
      } catch (error) {
        deleteError = error;
      }

      expect(databaseErrorCode(deleteError)).toBe('23001');
      expect(await container.tenancy.organisationRepository.findById(org.id)).toEqual(org);
    });

    it('blocks deleting an organisation that still has members or brands (on delete restrict)', async () => {
      const ownerUser = await insertUser('Org Owner');
      const org = await container.tenancy.organisationRepository.create({
        name: 'Non-Empty Org',
        createdByUserId: ownerUser.id,
      });
      await container.tenancy.brandRepository.create({
        organisationId: org.id,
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
