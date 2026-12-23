import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppContainer, createContainer } from '../composition/container.js';
import { createDatabase } from '../db/client.js';
import { databaseErrorCode } from '../db/connection-error.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  briefs,
  campaigns,
  clientFacts,
  conversationReads,
  conversations,
  knowledgeFacts,
  messages,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  session,
  user,
} from '../db/schema.js';
import type { AuthenticatedIdentity } from '../modules/authn/index.js';
import type { OrganisationPermission, OrganisationScope } from '../modules/authz/index.js';
import { createBriefsInfrastructure } from '../modules/briefs/index.js';
import { createConversationsInfrastructure } from '../modules/conversations/index.js';
import { createFactsInfrastructure } from '../modules/facts/index.js';
import { loadEnv } from '../shared/env.js';
import { NotFoundError } from '../shared/errors.js';
import { generateId, isUuidV7 } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import type { TransactionContext } from '../shared/unit-of-work.js';

describe('conversations, facts, and briefs repositories integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
  });

  const noopMailer: MailerPort = {
    async sendEmail() {},
  };

  let container: AppContainer;
  let testDb: ReturnType<typeof createDatabase>;
  let conversationRepo: ReturnType<
    typeof createConversationsInfrastructure
  >['conversationRepository'];
  let readRepo: ReturnType<typeof createConversationsInfrastructure>['conversationReadRepository'];
  let messageRepo: ReturnType<typeof createConversationsInfrastructure>['messageRepository'];
  let clientFactsRepo: ReturnType<typeof createFactsInfrastructure>['clientFactsRepository'];
  let knowledgeFactsRepo: ReturnType<typeof createFactsInfrastructure>['knowledgeFactsRepository'];
  let briefRepo: ReturnType<typeof createBriefsInfrastructure>['briefRepository'];

  async function expectPostgresCode(operation: Promise<unknown>, expectedCode: string) {
    try {
      await operation;
      throw new Error(`Expected Postgres error ${expectedCode}, but query succeeded`);
    } catch (error) {
      expect(databaseErrorCode(error)).toBe(expectedCode);
    }
  }

  async function createUser(
    name: string,
    roleKey?: 'platform_admin' | 'super_admin',
  ): Promise<{ id: string; identity: AuthenticatedIdentity }> {
    const id = generateId();
    const email = `repo-${id}@example.com`;
    await testDb.db.insert(user).values({
      id,
      name,
      email,
      emailVerified: true,
    });
    if (roleKey) {
      const role = await container.authz.authorizationRepository.findRoleByKey(roleKey);
      if (!role) {
        throw new Error(`Missing seeded role ${roleKey}`);
      }
      await container.authz.authorizationRepository.createPlatformRoleAssignment({
        userId: id,
        roleId: role.id,
        roleKey,
        grantedByUserId: null,
        grantedReason: 'repository integration test',
      });
    }
    return {
      id,
      identity: {
        userId: id,
        sessionId: generateId(),
        email,
        name,
        emailVerified: true,
        mfaEnabled: true,
      },
    };
  }

  async function createOrgWithCampaign(
    owner: { id: string; identity: AuthenticatedIdentity },
    name: string,
  ) {
    const { organisation } = await container.tenancy.organisationRepository.createWithOwner({
      name,
      createdByUserId: owner.id,
    });
    const campaign = await container.campaigns.createCampaign({
      actor: owner.identity,
      organisationId: organisation.id,
      name: `${name} Launch`,
      requestId: null,
    });
    return { organisation, campaign };
  }

  async function scopeFor(
    identity: AuthenticatedIdentity,
    organisationId: string,
    permission: OrganisationPermission,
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
    testDb = createDatabase(env.databaseUrl, { max: 12 });

    const convInfra = createConversationsInfrastructure(testDb.db);
    conversationRepo = convInfra.conversationRepository;
    readRepo = convInfra.conversationReadRepository;
    messageRepo = convInfra.messageRepository;

    const factsInfra = createFactsInfrastructure(testDb.db);
    clientFactsRepo = factsInfra.clientFactsRepository;
    knowledgeFactsRepo = factsInfra.knowledgeFactsRepository;

    const briefsInfra = createBriefsInfrastructure(testDb.db);
    briefRepo = briefsInfra.briefRepository;
  });

  beforeEach(async () => {
    await testDb.db.delete(auditLogs);
    await testDb.db.delete(briefs);
    await testDb.db.delete(knowledgeFacts);
    await testDb.db.delete(clientFacts);
    await testDb.db.delete(messages);
    await testDb.db.delete(conversationReads);
    await testDb.db.delete(conversations);
    await testDb.db.delete(campaigns);
    await testDb.db.delete(organisationMembers);
    await testDb.db.delete(organisations);
    await testDb.db.delete(platformRoleAssignments);
    await testDb.db.delete(session);
    await testDb.db.delete(user);
  });

  afterAll(async () => {
    await container.close();
    await testDb.close();
  });

  describe('conversations, conversation reads, and messages', () => {
    it('supports conversation CRUD, multi-org inbox filtering, state guards, reads, and message pagination', async () => {
      const ownerA = await createUser('Owner A');
      const ownerB = await createUser('Owner B');
      const staff = await createUser('Nusrat Jahan', 'platform_admin');
      const { organisation: orgA } = await createOrgWithCampaign(ownerA, 'Kanchan Bake House');
      const { organisation: orgB } = await createOrgWithCampaign(ownerB, 'Shapla Weaves');

      const writeScopeA = await scopeFor(
        ownerA.identity,
        orgA.id,
        'organisation:conversations:write',
      );
      const writeScopeB = await scopeFor(
        ownerB.identity,
        orgB.id,
        'organisation:conversations:write',
      );
      const staffScopeA = await scopeFor(
        staff.identity,
        orgA.id,
        'organisation:conversations:write',
      );

      const t1 = new Date('2026-12-01T10:00:00.000Z');
      const t2 = new Date('2026-12-01T10:05:00.000Z');
      const t3 = new Date('2026-12-01T10:10:00.000Z');

      const convA = await conversationRepo.create(writeScopeA, {
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
        lastMessageAt: t1,
      });
      expect(isUuidV7(convA.id)).toBe(true);
      expect(await conversationRepo.findByChannel(writeScopeA, 'website')).toEqual(convA);

      const convB = await conversationRepo.create(writeScopeB, {
        channel: 'whatsapp',
        state: 'staff_handling',
        handlerUserId: staff.id,
        lastMessageAt: t2,
      });

      const emptyList = await conversationRepo.listByOrganisationIds([]);
      expect(emptyList).toEqual({ items: [], total: 0 });

      const allInbox = await conversationRepo.listByOrganisationIds([orgA.id, orgB.id]);
      expect(allInbox.total).toBe(2);
      expect(allInbox.items.map((c) => c.id)).toEqual([convB.id, convA.id]);

      const filteredInbox = await conversationRepo.listByOrganisationIds([orgA.id, orgB.id], {
        channel: 'whatsapp',
        state: 'staff_handling',
      });
      expect(filteredInbox.items).toEqual([convB]);

      // Optimistic expectedState guard prevents invalid overwrite
      const staleTakeover = await conversationRepo.updateHandlerState(staffScopeA, {
        conversationId: convA.id,
        state: 'ai_handling',
        handlerUserId: null,
        expectedState: 'staff_handling',
      });
      expect(staleTakeover).toBeNull();

      const takenOver = await conversationRepo.updateHandlerState(staffScopeA, {
        conversationId: convA.id,
        state: 'staff_handling',
        handlerUserId: staff.id,
        expectedState: 'ai_handling',
      });
      expect(takenOver?.state).toBe('staff_handling');
      expect(takenOver?.handlerUserId).toBe(staff.id);

      // Append multiple messages and verify chronological ordering + cursor pagination + lastMessageAt
      const msg1 = await messageRepo.append(writeScopeA, {
        conversationId: convA.id,
        author: 'client',
        text: 'First message',
        sentAt: t1,
      });
      const msg2 = await messageRepo.append(staffScopeA, {
        conversationId: convA.id,
        author: 'staff',
        staffUserId: staff.id,
        text: 'Second message',
        sentAt: t2,
      });
      const [msg3] = await messageRepo.appendMany(writeScopeA, convA.id, [
        {
          author: 'ai',
          text: 'Third message',
          quickReplies: ['Yes', 'No'],
          sentAt: t3,
        },
      ]);
      expect(msg3?.quickReplies).toEqual(['Yes', 'No']);

      const updatedConvA = await conversationRepo.findById(writeScopeA, convA.id);
      expect(updatedConvA?.lastMessageAt.toISOString()).toBe(t3.toISOString());

      expect(
        (await messageRepo.listByConversation(writeScopeA, convA.id)).map((m) => m.id),
      ).toEqual([msg1.id, msg2.id, msg3?.id]);

      const latestTwo = await messageRepo.listByConversation(writeScopeA, convA.id, { limit: 2 });
      expect(latestTwo.map((m) => m.id)).toEqual([msg2.id, msg3?.id]);

      const beforeMsg3 = await messageRepo.listByConversation(writeScopeA, convA.id, {
        limit: 2,
        before: { sentAt: t3, id: msg3?.id ?? '' },
      });
      expect(beforeMsg3.map((m) => m.id)).toEqual([msg1.id, msg2.id]);
      expect((await messageRepo.findLatestByConversation(writeScopeA, convA.id))?.id).toBe(
        msg3?.id,
      );

      // Multi-org latest messages
      await messageRepo.append(writeScopeB, {
        conversationId: convB.id,
        author: 'client',
        text: 'Org B question',
        sentAt: t2,
      });
      const latestPerOrg = await messageRepo.listLatestForOrganisations(
        [orgA.id, orgB.id],
        [convA.id, convB.id],
      );
      expect(latestPerOrg).toHaveLength(2);

      // Monotonic conversation_reads upsert (older read timestamp never moves lastReadAt backwards)
      const read1 = await readRepo.upsert(staffScopeA, {
        conversationId: convA.id,
        staffUserId: staff.id,
        lastReadAt: t3,
      });
      expect(read1.lastReadAt.toISOString()).toBe(t3.toISOString());

      const readOlder = await readRepo.upsert(staffScopeA, {
        conversationId: convA.id,
        staffUserId: staff.id,
        lastReadAt: t1,
      });
      expect(readOlder.lastReadAt.toISOString()).toBe(t3.toISOString());
      expect((await readRepo.findByConversationAndStaff(staffScopeA, convA.id, staff.id))?.id).toBe(
        read1.id,
      );
      expect(await readRepo.listByOrganisationAndStaff(staffScopeA, staff.id)).toHaveLength(1);
      expect(await readRepo.listForStaffInOrganisations(staff.id, [orgA.id, orgB.id])).toHaveLength(
        1,
      );
    });

    it('enforces organisation-scope isolation across conversations, reads, and messages', async () => {
      const ownerA = await createUser('Owner A');
      const ownerB = await createUser('Owner B');
      const staff = await createUser('Staff', 'platform_admin');
      const { organisation: orgA } = await createOrgWithCampaign(ownerA, 'Org A');
      const { organisation: orgB } = await createOrgWithCampaign(ownerB, 'Org B');

      const scopeA = await scopeFor(ownerA.identity, orgA.id, 'organisation:conversations:write');
      const scopeB = await scopeFor(ownerB.identity, orgB.id, 'organisation:conversations:write');

      const convA = await conversationRepo.create(scopeA, {
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
      });
      await messageRepo.append(scopeA, {
        conversationId: convA.id,
        author: 'client',
        text: 'Secret Org A message',
      });

      expect(await conversationRepo.findById(scopeB, convA.id)).toBeNull();
      expect(
        await conversationRepo.updateHandlerState(scopeB, {
          conversationId: convA.id,
          state: 'staff_handling',
          handlerUserId: staff.id,
        }),
      ).toBeNull();
      expect(await messageRepo.listByConversation(scopeB, convA.id)).toEqual([]);
      expect(await messageRepo.findLatestByConversation(scopeB, convA.id)).toBeNull();

      await expect(
        messageRepo.append(scopeB, {
          conversationId: convA.id,
          author: 'client',
          text: 'Cross-tenant injection',
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        readRepo.upsert(scopeB, {
          conversationId: convA.id,
          staffUserId: staff.id,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('serializes concurrent message appends and preserves latest last_message_at without lost updates', async () => {
      const owner = await createUser('Owner');
      const { organisation: org } = await createOrgWithCampaign(owner, 'Concurrent Chat Org');
      const scope = await scopeFor(owner.identity, org.id, 'organisation:conversations:write');

      const baseMs = Date.parse('2026-12-01T12:00:00.000Z');
      const conv = await conversationRepo.create(scope, {
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
        lastMessageAt: new Date(baseMs),
      });
      const inserted = await Promise.all(
        [0, 3, 1, 2].map((offset) =>
          testDb.unitOfWork.runInTransaction((tx) =>
            messageRepo.append(
              scope,
              {
                conversationId: conv.id,
                author: 'client',
                text: `Concurrent message ${offset}`,
                sentAt: new Date(baseMs + offset * 1000),
              },
              tx,
            ),
          ),
        ),
      );

      expect(inserted).toHaveLength(4);
      const listed = await messageRepo.listByConversation(scope, conv.id);
      expect(listed.map((m) => m.text)).toEqual([
        'Concurrent message 0',
        'Concurrent message 1',
        'Concurrent message 2',
        'Concurrent message 3',
      ]);

      const reloaded = await conversationRepo.findById(scope, conv.id);
      expect(reloaded?.lastMessageAt.toISOString()).toBe(new Date(baseMs + 3000).toISOString());
    });
  });

  describe('client_facts and knowledge_facts', () => {
    it('performs atomic per-field JSONB merge under concurrent updates without overwriting sibling fields', async () => {
      const owner = await createUser('Owner');
      const { organisation: org } = await createOrgWithCampaign(owner, 'Atomic Facts Org');
      const scope = await scopeFor(owner.identity, org.id, 'organisation:facts:write');

      await Promise.all([
        clientFactsRepo.mergeData(scope, { companyName: 'Atomic Facts Org' }),
        clientFactsRepo.mergeData(scope, { industry: 'Apparel' }),
        clientFactsRepo.mergeData(scope, { website: 'https://atomic.example' }),
        clientFactsRepo.mergeData(scope, { ageRange: '22-40' }),
        clientFactsRepo.mergeData(scope, { totalBudget: 2_500_000 }),
      ]);

      const stored = await clientFactsRepo.findByOrganisation(scope);
      expect(stored?.data).toEqual({
        companyName: 'Atomic Facts Org',
        industry: 'Apparel',
        website: 'https://atomic.example',
        ageRange: '22-40',
        totalBudget: 2_500_000,
      });

      // Null explicitly clears one field without touching others; undefined is ignored
      const updated = await clientFactsRepo.mergeData(scope, {
        website: null,
        industry: undefined,
      });
      expect(updated.data).toEqual({
        companyName: 'Atomic Facts Org',
        industry: 'Apparel',
        website: null,
        ageRange: '22-40',
        totalBudget: 2_500_000,
      });

      // Full upsertData replaces JSONB payload cleanly
      const replaced = await clientFactsRepo.upsertData(scope, { companyName: 'Replaced' });
      expect(replaced.data).toEqual({ companyName: 'Replaced' });
    });

    it('supports knowledge_facts CRUD and enforces organisation-scope isolation', async () => {
      const ownerA = await createUser('Owner A');
      const ownerB = await createUser('Owner B');
      const { organisation: orgA, campaign: campA } = await createOrgWithCampaign(ownerA, 'Org A');
      const { organisation: orgB } = await createOrgWithCampaign(ownerB, 'Org B');

      const scopeA = await scopeFor(ownerA.identity, orgA.id, 'organisation:facts:write');
      const scopeB = await scopeFor(ownerB.identity, orgB.id, 'organisation:facts:write');

      const t1 = new Date('2026-12-01T08:00:00.000Z');
      const t2 = new Date('2026-12-01T09:00:00.000Z');

      const f1 = await knowledgeFactsRepo.create(scopeA, {
        campaignId: campA.id,
        statement: 'Fact 1',
        source: 'chat',
        createdByUserId: ownerA.id,
        learnedAt: t1,
      });
      const [f2] = await knowledgeFactsRepo.createMany(scopeA, [
        {
          campaignId: null,
          statement: 'Fact 2',
          source: 'brief',
          learnedAt: t2,
        },
      ]);

      const listed = await knowledgeFactsRepo.listByOrganisation(scopeA);
      expect(listed.total).toBe(2);
      expect(listed.items.map((f) => f.id)).toEqual([f2?.id, f1.id]);

      const byCampaign = await knowledgeFactsRepo.listByOrganisation(scopeA, {
        campaignId: campA.id,
      });
      expect(byCampaign.items.map((f) => f.id)).toEqual([f1.id]);

      // Cross-tenant isolation
      expect(await knowledgeFactsRepo.findById(scopeB, f1.id)).toBeNull();
      expect(await knowledgeFactsRepo.updateStatement(scopeB, f1.id, 'Hijack')).toBeNull();
      expect(await knowledgeFactsRepo.deleteById(scopeB, f1.id)).toBe(false);
      expect(await clientFactsRepo.findByOrganisation(scopeB)).toBeNull();

      const updated = await knowledgeFactsRepo.updateStatement(scopeA, f1.id, 'Updated Fact 1');
      expect(updated?.statement).toBe('Updated Fact 1');
      expect(await knowledgeFactsRepo.deleteById(scopeA, f1.id)).toBe(true);
      expect(await knowledgeFactsRepo.findById(scopeA, f1.id)).toBeNull();
    });
  });

  describe('briefs', () => {
    function briefInput(campaignId: string, createdByUserId: string) {
      return {
        campaignId,
        status: 'staff_review' as const,
        businessName: 'Kanchan Bake House',
        offer: 'Sourdough bread box',
        goal: 'Increase weekend footfall',
        audienceAreas: ['Dhaka'],
        audienceAgeMin: 22,
        audienceAgeMax: 45,
        audienceInterests: ['Artisan bakery'],
        budget: 1_500_000,
        durationDays: 14,
        keyMessage: 'Baked fresh daily',
        tone: 'Warm',
        createdByUserId,
      };
    }

    it('enforces Q1 visibility filters between staff ("all") and clients ("client_visible")', async () => {
      const owner = await createUser('Owner');
      const staff = await createUser('Staff', 'platform_admin');
      const { organisation: org, campaign } = await createOrgWithCampaign(owner, 'Briefs Org');

      const staffScope = await scopeFor(staff.identity, org.id, 'organisation:briefs:write');
      const clientScope = await scopeFor(owner.identity, org.id, 'organisation:briefs:read');

      const v1 = await briefRepo.createNextVersion(staffScope, briefInput(campaign.id, staff.id));
      expect(v1.version).toBe(1);
      expect(v1.status).toBe('staff_review');

      // While v1 is in staff_review, clients cannot see it (Q1)
      expect(
        await briefRepo.listByCampaign(clientScope, campaign.id, { visibility: 'client_visible' }),
      ).toEqual([]);
      expect(
        await briefRepo.findLatestByCampaign(clientScope, campaign.id, {
          visibility: 'client_visible',
        }),
      ).toBeNull();
      expect(
        await briefRepo.findById(clientScope, v1.id, { visibility: 'client_visible' }),
      ).toBeNull();

      // Internal staff sign-off keeps staff_review -> still hidden from client
      const internalApproved = await briefRepo.recordStaffApproval(staffScope, {
        briefId: v1.id,
        staffApprovedByUserId: staff.id,
        staffApprovedAt: new Date('2026-12-01T10:00:00.000Z'),
        nextStatus: 'staff_review',
        expectedCurrentStatus: 'staff_review',
      });
      expect(internalApproved?.status).toBe('staff_review');
      expect(
        await briefRepo.findLatestByCampaign(clientScope, campaign.id, {
          visibility: 'client_visible',
        }),
      ).toBeNull();

      // Sending to client transitions to client_review -> visible to client
      const sentToClient = await briefRepo.recordStaffApproval(staffScope, {
        briefId: v1.id,
        staffApprovedByUserId: staff.id,
        staffApprovedAt: new Date('2026-12-01T10:05:00.000Z'),
        nextStatus: 'client_review',
        expectedCurrentStatus: 'staff_review',
      });
      expect(sentToClient?.status).toBe('client_review');

      // Client requests changes on v1, staff generates v2 in staff_review
      const v1Changes = await briefRepo.recordClientDecision(clientScope, {
        briefId: v1.id,
        clientDecision: 'changes_requested',
        clientDecidedByUserId: owner.id,
        clientDecidedAt: new Date('2026-12-01T11:00:00.000Z'),
        clientComment: 'Focus on Gulshan and Banani only',
        expectedCurrentStatus: 'client_review',
      });
      expect(v1Changes?.status).toBe('changes_requested');

      const v2 = await briefRepo.createNextVersion(staffScope, briefInput(campaign.id, staff.id));
      expect(v2.version).toBe(2);

      // Staff sees [v1, v2] and latest = v2
      const staffVersions = await briefRepo.listByCampaign(staffScope, campaign.id, {
        visibility: 'all',
      });
      expect(staffVersions.map((b) => b.version)).toEqual([1, 2]);
      expect(
        (await briefRepo.findLatestByCampaign(staffScope, campaign.id, { visibility: 'all' }))?.id,
      ).toBe(v2.id);

      // Client sees only [v1] and latest = v1 while v2 is still in staff_review
      const clientVersions = await briefRepo.listByCampaign(clientScope, campaign.id, {
        visibility: 'client_visible',
      });
      expect(clientVersions.map((b) => b.id)).toEqual([v1.id]);
      expect(
        (
          await briefRepo.findLatestByCampaign(clientScope, campaign.id, {
            visibility: 'client_visible',
          })
        )?.id,
      ).toBe(v1.id);
      expect(
        await briefRepo.findById(clientScope, v2.id, { visibility: 'client_visible' }),
      ).toBeNull();

      // findByIdForUpdate inside transaction locks the brief row and stale expectedCurrentStatus is refused
      await testDb.unitOfWork.runInTransaction(async (tx) => {
        const locked = await briefRepo.findByIdForUpdate(staffScope, v1.id, tx);
        expect(locked?.id).toBe(v1.id);
        expect(
          await briefRepo.recordClientDecision(
            clientScope,
            {
              briefId: v1.id,
              clientDecision: 'approved',
              clientDecidedByUserId: owner.id,
              clientDecidedAt: new Date('2026-12-01T11:30:00.000Z'),
              clientComment: null,
              expectedCurrentStatus: 'client_review',
            },
            tx,
          ),
        ).toBeNull();
      });
    });

    it('serializes concurrent createNextVersion calls via campaign FOR UPDATE lock without version collisions', async () => {
      const owner = await createUser('Owner');
      const { organisation: org, campaign } = await createOrgWithCampaign(
        owner,
        'Concurrent Brief',
      );
      const scope = await scopeFor(owner.identity, org.id, 'organisation:briefs:write');

      const created = await Promise.all(
        Array.from({ length: 5 }, () =>
          testDb.unitOfWork.runInTransaction((tx) =>
            briefRepo.createNextVersion(scope, briefInput(campaign.id, owner.id), tx),
          ),
        ),
      );

      const versions = created.map((b) => b.version).sort((a, b) => a - b);
      expect(versions).toEqual([1, 2, 3, 4, 5]);
    });

    it('enforces cross-tenant isolation, transaction rollback, unique constraints, and ON DELETE RESTRICT', async () => {
      const ownerA = await createUser('Owner A');
      const ownerB = await createUser('Owner B');
      const { organisation: orgA, campaign: campA } = await createOrgWithCampaign(ownerA, 'Org A');
      const { organisation: orgB } = await createOrgWithCampaign(ownerB, 'Org B');

      const scopeA = await scopeFor(ownerA.identity, orgA.id, 'organisation:briefs:write');
      const scopeB = await scopeFor(ownerB.identity, orgB.id, 'organisation:briefs:write');
      const convScopeA = await scopeFor(
        ownerA.identity,
        orgA.id,
        'organisation:conversations:write',
      );

      // Cross-tenant createNextVersion targeting Org A's campaign throws NotFoundError
      await expect(
        briefRepo.createNextVersion(scopeB, briefInput(campA.id, ownerB.id)),
      ).rejects.toBeInstanceOf(NotFoundError);

      // Duplicate channel in one org fails with unique violation (23505)
      await conversationRepo.create(convScopeA, {
        channel: 'instagram',
        state: 'ai_handling',
        handlerUserId: null,
      });
      await expectPostgresCode(
        conversationRepo.create(convScopeA, {
          channel: 'instagram',
          state: 'ai_handling',
          handlerUserId: null,
        }),
        '23505',
      );

      // Rolled-back transaction leaves no brief version
      await expect(
        testDb.unitOfWork.runInTransaction(async (tx) => {
          await briefRepo.createNextVersion(scopeA, briefInput(campA.id, ownerA.id), tx);
          throw new Error('Force rollback');
        }),
      ).rejects.toThrow('Force rollback');
      expect(await briefRepo.listByCampaign(scopeA, campA.id)).toEqual([]);

      // Committed brief blocks deleting parent campaign and parent organisation (23001)
      const brief = await briefRepo.createNextVersion(scopeA, briefInput(campA.id, ownerA.id));
      expect(await briefRepo.findById(scopeB, brief.id)).toBeNull();
      await expectPostgresCode(
        testDb.db.delete(campaigns).where(eq(campaigns.id, campA.id)),
        '23001',
      );
      await expectPostgresCode(
        testDb.db.delete(organisations).where(eq(organisations.id, orgA.id)),
        '23001',
      );
    });
  });
});
