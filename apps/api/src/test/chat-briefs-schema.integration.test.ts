import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { databaseErrorCode } from '../db/connection-error.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  briefs,
  campaigns,
  clientFacts,
  conversationReads,
  conversations,
  knowledgeFacts,
  messages,
  organisations,
  user,
} from '../db/schema.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import { openTestDatabase, type TestDatabase } from './database.js';

describe('conversations, facts, and briefs database constraints integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
  });

  let database: TestDatabase;

  async function expectPostgresCode(operation: Promise<unknown>, expectedCode: string) {
    try {
      await operation;
      throw new Error(`Expected Postgres error ${expectedCode}, but query succeeded`);
    } catch (error) {
      expect(databaseErrorCode(error)).toBe(expectedCode);
    }
  }

  async function insertUser(name = 'Test Staff') {
    const id = generateId();
    await database.db.insert(user).values({
      id,
      name,
      email: `schema-${id}@example.com`,
      emailVerified: true,
    });
    return id;
  }

  async function insertOrganisation(createdByUserId: string, name = 'Kanchan Bake House') {
    const id = generateId();
    await database.db.insert(organisations).values({
      id,
      name,
      createdByUserId,
    });
    return id;
  }

  async function insertCampaign(organisationId: string, createdByUserId: string, number = 1) {
    const id = generateId();
    await database.db.insert(campaigns).values({
      id,
      organisationId,
      number,
      name: `Run ${number}`,
      stage: 'intake',
      createdByUserId,
    });
    return id;
  }

  function validBriefValues(
    organisationId: string,
    campaignId: string,
    overrides: Partial<typeof briefs.$inferInsert> = {},
  ): typeof briefs.$inferInsert {
    return {
      id: generateId(),
      organisationId,
      campaignId,
      version: 1,
      status: 'draft',
      businessName: 'Kanchan Bake House',
      offer: 'Artisanal sourdough loaves',
      goal: 'Drive weekend store visits',
      audienceAreas: ['Dhaka'],
      audienceAgeMin: 22,
      audienceAgeMax: 45,
      audienceInterests: ['Bakery'],
      budget: 500_000,
      durationDays: 14,
      keyMessage: 'Freshly baked every morning',
      tone: 'Warm and welcoming',
      ...overrides,
    };
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    database = openTestDatabase(env);
  });

  beforeEach(async () => {
    await database.db.delete(briefs);
    await database.db.delete(knowledgeFacts);
    await database.db.delete(clientFacts);
    await database.db.delete(messages);
    await database.db.delete(conversationReads);
    await database.db.delete(conversations);
    await database.db.delete(campaigns);
    await database.db.delete(organisations);
    await database.db.delete(user);
  });

  afterAll(async () => {
    await database.close();
  });

  describe('1. Conversation handler/state CHECK', () => {
    it('allows ai_handling without handler and staff_handling with handler', async () => {
      const staffId = await insertUser('Nusrat Jahan');
      const orgId = await insertOrganisation(staffId);

      await database.db.insert(conversations).values([
        {
          id: generateId(),
          organisationId: orgId,
          channel: 'website',
          state: 'ai_handling',
          handlerUserId: null,
        },
        {
          id: generateId(),
          organisationId: orgId,
          channel: 'whatsapp',
          state: 'staff_handling',
          handlerUserId: staffId,
        },
      ]);

      const rows = await database.db.select().from(conversations);
      expect(rows).toHaveLength(2);
    });

    it('rejects mismatched state/handler combinations and excluded waiting_for_staff state', async () => {
      const staffId = await insertUser('Nusrat Jahan');
      const orgId = await insertOrganisation(staffId);

      await expectPostgresCode(
        database.db.insert(conversations).values({
          id: generateId(),
          organisationId: orgId,
          channel: 'website',
          state: 'ai_handling',
          handlerUserId: staffId,
        }),
        '23514',
      );

      await expectPostgresCode(
        database.db.insert(conversations).values({
          id: generateId(),
          organisationId: orgId,
          channel: 'whatsapp',
          state: 'staff_handling',
          handlerUserId: null,
        }),
        '23514',
      );

      await expectPostgresCode(
        database.db.insert(conversations).values({
          id: generateId(),
          organisationId: orgId,
          channel: 'messenger',
          state: 'waiting_for_staff',
          handlerUserId: null,
        }),
        '23514',
      );
    });
  });

  describe('2. Message author/staff_user_id CHECK', () => {
    it('allows staff author with staff_user_id and non-staff authors without staff_user_id', async () => {
      const staffId = await insertUser('Tanvir Ahmed');
      const orgId = await insertOrganisation(staffId);
      const conversationId = generateId();

      await database.db.insert(conversations).values({
        id: conversationId,
        organisationId: orgId,
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
      });

      await database.db.insert(messages).values([
        {
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'client',
          staffUserId: null,
          text: 'Hello there',
        },
        {
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'ai',
          staffUserId: null,
          text: 'How can we help?',
        },
        {
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'system',
          staffUserId: null,
          text: 'Staff joined',
        },
        {
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'staff',
          staffUserId: staffId,
          text: 'Happy to assist',
        },
      ]);

      const rows = await database.db.select().from(messages);
      expect(rows).toHaveLength(4);
    });

    it('rejects staff author without staff_user_id and non-staff author with staff_user_id', async () => {
      const staffId = await insertUser('Tanvir Ahmed');
      const orgId = await insertOrganisation(staffId);
      const conversationId = generateId();

      await database.db.insert(conversations).values({
        id: conversationId,
        organisationId: orgId,
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
      });

      await expectPostgresCode(
        database.db.insert(messages).values({
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'staff',
          staffUserId: null,
          text: 'Missing staff id',
        }),
        '23514',
      );

      await expectPostgresCode(
        database.db.insert(messages).values({
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'ai',
          staffUserId: staffId,
          text: 'AI cannot have staff id',
        }),
        '23514',
      );

      await expectPostgresCode(
        database.db.insert(messages).values({
          id: generateId(),
          organisationId: orgId,
          conversationId,
          author: 'client',
          staffUserId: staffId,
          text: 'Client cannot have staff id',
        }),
        '23514',
      );
    });
  });

  describe('3. UNIQUE (organisation_id, channel) on conversations', () => {
    it('allows same channel across different organisations and rejects duplicates in one organisation', async () => {
      const userId = await insertUser();
      const orgA = await insertOrganisation(userId, 'Org A');
      const orgB = await insertOrganisation(userId, 'Org B');

      await database.db.insert(conversations).values([
        {
          id: generateId(),
          organisationId: orgA,
          channel: 'instagram',
          state: 'ai_handling',
          handlerUserId: null,
        },
        {
          id: generateId(),
          organisationId: orgB,
          channel: 'instagram',
          state: 'ai_handling',
          handlerUserId: null,
        },
      ]);

      await expectPostgresCode(
        database.db.insert(conversations).values({
          id: generateId(),
          organisationId: orgA,
          channel: 'instagram',
          state: 'ai_handling',
          handlerUserId: null,
        }),
        '23505',
      );
    });
  });

  describe('4. UNIQUE (campaign_id, version) on briefs', () => {
    it('allows sequential versions per campaign and rejects duplicate versions', async () => {
      const userId = await insertUser();
      const orgId = await insertOrganisation(userId);
      const campaignA = await insertCampaign(orgId, userId, 1);
      const campaignB = await insertCampaign(orgId, userId, 2);

      await database.db
        .insert(briefs)
        .values([
          validBriefValues(orgId, campaignA, { version: 1 }),
          validBriefValues(orgId, campaignA, { version: 2 }),
          validBriefValues(orgId, campaignB, { version: 1 }),
        ]);

      await expectPostgresCode(
        database.db.insert(briefs).values(validBriefValues(orgId, campaignA, { version: 1 })),
        '23505',
      );
    });
  });

  describe('5. Briefs client_comment rule', () => {
    it('allows null or approved client decisions without comment, and changes_requested with non-blank comment', async () => {
      const userId = await insertUser();
      const orgId = await insertOrganisation(userId);
      const campaignId = await insertCampaign(orgId, userId, 1);

      await database.db.insert(briefs).values([
        validBriefValues(orgId, campaignId, {
          version: 1,
          clientDecision: null,
          clientComment: null,
        }),
        validBriefValues(orgId, campaignId, {
          version: 2,
          status: 'approved',
          clientDecision: 'approved',
          clientDecidedByUserId: userId,
          clientDecidedAt: new Date(),
          clientComment: null,
        }),
        validBriefValues(orgId, campaignId, {
          version: 3,
          status: 'changes_requested',
          clientDecision: 'changes_requested',
          clientDecidedByUserId: userId,
          clientDecidedAt: new Date(),
          clientComment: 'Please add Chittagong delivery areas',
        }),
      ]);

      const rows = await database.db.select().from(briefs);
      expect(rows).toHaveLength(3);
    });

    it('rejects changes_requested when client_comment is null or whitespace-only', async () => {
      const userId = await insertUser();
      const orgId = await insertOrganisation(userId);
      const campaignId = await insertCampaign(orgId, userId, 1);

      await expectPostgresCode(
        database.db.insert(briefs).values(
          validBriefValues(orgId, campaignId, {
            version: 1,
            status: 'changes_requested',
            clientDecision: 'changes_requested',
            clientDecidedByUserId: userId,
            clientDecidedAt: new Date(),
            clientComment: null,
          }),
        ),
        '23514',
      );

      await expectPostgresCode(
        database.db.insert(briefs).values(
          validBriefValues(orgId, campaignId, {
            version: 2,
            status: 'changes_requested',
            clientDecision: 'changes_requested',
            clientDecidedByUserId: userId,
            clientDecidedAt: new Date(),
            clientComment: '   ',
          }),
        ),
        '23514',
      );
    });
  });

  describe('6. ON DELETE RESTRICT', () => {
    it('prevents deleting organisations, campaigns, conversations, or users referenced by new tables', async () => {
      const ownerId = await insertUser('Owner');
      const staffId = await insertUser('Staff');
      const approverId = await insertUser('Approver');
      const orgId = await insertOrganisation(ownerId);
      const campaignId = await insertCampaign(orgId, ownerId, 1);
      const conversationId = generateId();

      await database.db.insert(conversations).values({
        id: conversationId,
        organisationId: orgId,
        channel: 'website',
        state: 'staff_handling',
        handlerUserId: staffId,
      });

      await database.db.insert(conversationReads).values({
        id: generateId(),
        organisationId: orgId,
        conversationId,
        staffUserId: staffId,
      });

      await database.db.insert(messages).values({
        id: generateId(),
        organisationId: orgId,
        conversationId,
        author: 'staff',
        staffUserId: staffId,
        text: 'Taking over',
      });

      await database.db.insert(clientFacts).values({
        id: generateId(),
        organisationId: orgId,
        data: { website: 'https://example.com' },
      });

      await database.db.insert(knowledgeFacts).values({
        id: generateId(),
        organisationId: orgId,
        campaignId,
        statement: 'Delivers across Dhaka',
        source: 'chat',
        createdByUserId: approverId,
      });

      await database.db.insert(briefs).values(
        validBriefValues(orgId, campaignId, {
          version: 1,
          createdByUserId: approverId,
          staffApprovedByUserId: staffId,
          staffApprovedAt: new Date(),
          clientDecision: 'approved',
          clientDecidedByUserId: ownerId,
          clientDecidedAt: new Date(),
        }),
      );

      await expectPostgresCode(
        database.db.delete(organisations).where(eq(organisations.id, orgId)),
        '23001',
      );
      await expectPostgresCode(
        database.db.delete(campaigns).where(eq(campaigns.id, campaignId)),
        '23001',
      );
      await expectPostgresCode(
        database.db.delete(conversations).where(eq(conversations.id, conversationId)),
        '23001',
      );
      await expectPostgresCode(database.db.delete(user).where(eq(user.id, staffId)), '23001');
      await expectPostgresCode(database.db.delete(user).where(eq(user.id, approverId)), '23001');
    });
  });
});
