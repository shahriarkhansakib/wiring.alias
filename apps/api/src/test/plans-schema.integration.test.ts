import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { databaseErrorCode } from '../db/connection-error.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import { budgetPlans, campaigns, organisations, user } from '../db/schema.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import { openTestDatabase, type TestDatabase } from './database.js';

describe('budget_plans database schema & constraints integration', () => {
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
      email: `plans-schema-${id}@example.com`,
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
      name: `Campaign ${number}`,
      stage: 'plan',
      createdByUserId,
    });
    return id;
  }

  function validPlanValues(
    organisationId: string,
    campaignId: string,
    overrides: Partial<typeof budgetPlans.$inferInsert> = {},
  ): typeof budgetPlans.$inferInsert {
    return {
      id: generateId(),
      organisationId,
      campaignId,
      version: 1,
      status: 'staff_review',
      totalPoisha: 3_000_000,
      durationDays: 14,
      expectedMessagesLow: 150,
      expectedMessagesHigh: 250,
      allocations: [
        { placement: 'facebook_feed', amount: 1_500_000 },
        { placement: 'instagram_feed', amount: 900_000 },
        { placement: 'stories', amount: 600_000 },
      ],
      researchPoints: ['Weekend evenings drive highest message intent in Dhaka.'],
      competitorNotes: ['Local bakeries boost static menu posts.'],
      assumptions: ['Team responds within 15 minutes during business hours.'],
      ...overrides,
    };
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    database = openTestDatabase(env);
  });

  beforeEach(async () => {
    await database.db.delete(budgetPlans);
    await database.db.delete(campaigns);
    await database.db.delete(organisations);
    await database.db.delete(user);
  });

  afterAll(async () => {
    await database?.close();
  });

  describe('happy paths', () => {
    it('inserts valid immutable plan versions across statuses, sequential versions, and Unicode text', async () => {
      const staffId = await insertUser('Nusrat Jahan');
      const clientId = await insertUser('Farzana');
      const orgId = await insertOrganisation(clientId);
      const campaignA = await insertCampaign(orgId, clientId, 1);
      const campaignB = await insertCampaign(orgId, clientId, 2);
      const now = new Date();

      await database.db.insert(budgetPlans).values([
        validPlanValues(orgId, campaignA, {
          version: 1,
          status: 'changes_requested',
          createdByUserId: staffId,
          staffApprovedByUserId: staffId,
          staffApprovedAt: now,
          clientDecision: 'changes_requested',
          clientDecidedByUserId: clientId,
          clientDecidedAt: now,
          clientComment: 'ঈদের আগে ইনস্টাগ্রাম বাজেট বাড়ান।',
        }),
        validPlanValues(orgId, campaignA, {
          version: 2,
          status: 'approved',
          totalPoisha: 2_147_483_647,
          allocations: [{ placement: 'facebook_feed', amount: 2_147_483_647 }],
          createdByUserId: staffId,
          staffApprovedByUserId: staffId,
          staffApprovedAt: now,
          clientDecision: 'approved',
          clientDecidedByUserId: clientId,
          clientDecidedAt: now,
          clientComment: null,
        }),
        validPlanValues(orgId, campaignB, {
          version: 1,
          status: 'draft',
          totalPoisha: 0,
          expectedMessagesLow: 0,
          expectedMessagesHigh: 0,
          allocations: [{ placement: 'stories', amount: 0 }],
          competitorNotes: [],
          assumptions: [],
        }),
      ]);

      const rows = await database.db.select().from(budgetPlans);
      expect(rows).toHaveLength(3);
    });

    it('creates all expected unique and non-unique indexes on budget_plans', async () => {
      const result = await database.db.execute<{ indexname: string }>(
        sql`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'budget_plans'`,
      );
      const names = result.rows.map((row) => row.indexname);
      expect(names).toEqual(
        expect.arrayContaining([
          'budget_plans_pkey',
          'uq_budget_plans_campaign_version',
          'idx_budget_plans_organisation_id',
          'idx_budget_plans_campaign_id',
          'idx_budget_plans_org_status',
        ]),
      );
    });
  });

  describe('edge cases', () => {
    it('enforces paired nullability for staff approval and client decision columns', async () => {
      const staffId = await insertUser('Tanvir');
      const orgId = await insertOrganisation(staffId);
      const campaignId = await insertCampaign(orgId, staffId, 1);

      // staff_approved_by_user_id without timestamp
      await expectPostgresCode(
        database.db.insert(budgetPlans).values(
          validPlanValues(orgId, campaignId, {
            version: 1,
            staffApprovedByUserId: staffId,
            staffApprovedAt: null,
          }),
        ),
        '23514',
      );

      // staff_approved_at without actor
      await expectPostgresCode(
        database.db.insert(budgetPlans).values(
          validPlanValues(orgId, campaignId, {
            version: 2,
            staffApprovedByUserId: null,
            staffApprovedAt: new Date(),
          }),
        ),
        '23514',
      );

      // approved with non-null comment
      await expectPostgresCode(
        database.db.insert(budgetPlans).values(
          validPlanValues(orgId, campaignId, {
            version: 3,
            status: 'approved',
            clientDecision: 'approved',
            clientDecidedByUserId: staffId,
            clientDecidedAt: new Date(),
            clientComment: 'Not allowed when approved',
          }),
        ),
        '23514',
      );

      // changes_requested with null or whitespace-only comment
      await expectPostgresCode(
        database.db.insert(budgetPlans).values(
          validPlanValues(orgId, campaignId, {
            version: 4,
            status: 'changes_requested',
            clientDecision: 'changes_requested',
            clientDecidedByUserId: staffId,
            clientDecidedAt: new Date(),
            clientComment: null,
          }),
        ),
        '23514',
      );

      await expectPostgresCode(
        database.db.insert(budgetPlans).values(
          validPlanValues(orgId, campaignId, {
            version: 5,
            status: 'changes_requested',
            clientDecision: 'changes_requested',
            clientDecidedByUserId: staffId,
            clientDecidedAt: new Date(),
            clientComment: '   ',
          }),
        ),
        '23514',
      );

      // null client_decision with stray client_comment
      await expectPostgresCode(
        database.db.insert(budgetPlans).values(
          validPlanValues(orgId, campaignId, {
            version: 6,
            clientDecision: null,
            clientComment: 'Stray comment',
          }),
        ),
        '23514',
      );
    });
  });

  describe('error cases', () => {
    it('rejects duplicate (campaign_id, version) pairs', async () => {
      const userId = await insertUser();
      const orgId = await insertOrganisation(userId);
      const campaignId = await insertCampaign(orgId, userId, 1);

      await database.db
        .insert(budgetPlans)
        .values(validPlanValues(orgId, campaignId, { version: 1 }));
      await expectPostgresCode(
        database.db.insert(budgetPlans).values(validPlanValues(orgId, campaignId, { version: 1 })),
        '23505',
      );
    });

    it('rejects invalid version, status, total_poisha, duration_days, and expected_messages range', async () => {
      const userId = await insertUser();
      const orgId = await insertOrganisation(userId);
      const campaignId = await insertCampaign(orgId, userId, 1);

      const invalidCases: Partial<typeof budgetPlans.$inferInsert>[] = [
        { version: 0 },
        { version: -1 },
        { version: 2, status: 'pending_ai' },
        { version: 3, totalPoisha: -100 },
        { version: 4, durationDays: 0 },
        { version: 5, durationDays: -7 },
        { version: 6, expectedMessagesLow: -1, expectedMessagesHigh: 10 },
        { version: 7, expectedMessagesLow: 250, expectedMessagesHigh: 150 },
      ];

      for (const bad of invalidCases) {
        await expectPostgresCode(
          database.db.insert(budgetPlans).values(validPlanValues(orgId, campaignId, bad)),
          '23514',
        );
      }
    });

    it('rejects empty JSONB arrays for allocations and research_points', async () => {
      const userId = await insertUser();
      const orgId = await insertOrganisation(userId);
      const campaignId = await insertCampaign(orgId, userId, 1);

      await expectPostgresCode(
        database.db
          .insert(budgetPlans)
          .values(validPlanValues(orgId, campaignId, { allocations: [] })),
        '23514',
      );

      await expectPostgresCode(
        database.db
          .insert(budgetPlans)
          .values(validPlanValues(orgId, campaignId, { version: 2, researchPoints: [] })),
        '23514',
      );

      // Non-array JSONB values are also rejected at SQL level.
      await expectPostgresCode(
        database.db.execute(
          sql`INSERT INTO budget_plans (
            id, organisation_id, campaign_id, version, status, total_poisha, duration_days,
            expected_messages_low, expected_messages_high, allocations, research_points
          ) VALUES (
            ${generateId()}::uuid, ${orgId}::uuid, ${campaignId}::uuid, 3, 'draft', 100, 7,
            10, 20, '{}'::jsonb, '["ok"]'::jsonb
          )`,
        ),
        '23514',
      );
    });

    it('enforces foreign keys and ON DELETE RESTRICT on referenced orgs, campaigns, and users', async () => {
      const creatorId = await insertUser('Creator');
      const staffId = await insertUser('Staff');
      const clientId = await insertUser('Client');
      const orgId = await insertOrganisation(clientId);
      const campaignId = await insertCampaign(orgId, clientId, 1);
      const now = new Date();

      await expectPostgresCode(
        database.db.insert(budgetPlans).values(validPlanValues(generateId(), campaignId)),
        '23503',
      );

      await expectPostgresCode(
        database.db.insert(budgetPlans).values(validPlanValues(orgId, generateId())),
        '23503',
      );

      await database.db.insert(budgetPlans).values(
        validPlanValues(orgId, campaignId, {
          status: 'approved',
          createdByUserId: creatorId,
          staffApprovedByUserId: staffId,
          staffApprovedAt: now,
          clientDecision: 'approved',
          clientDecidedByUserId: clientId,
          clientDecidedAt: now,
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
      await expectPostgresCode(database.db.delete(user).where(eq(user.id, creatorId)), '23001');
      await expectPostgresCode(database.db.delete(user).where(eq(user.id, staffId)), '23001');
      await expectPostgresCode(database.db.delete(user).where(eq(user.id, clientId)), '23001');
    });
  });
});
