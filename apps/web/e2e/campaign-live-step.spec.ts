import type { CampaignDto, Organisation } from '@alias/contracts';
import { expect, type Page, type Route, test } from '@playwright/test';
import { expectNoAxeViolations, horizontalOverflow, prepareDemo } from './support';

const OWNER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MEMBER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STAFF_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SESSION_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ORG_ID = '11111111-1111-4111-8111-111111111111';
const CAMP_ID = '33333333-3333-4333-8333-333333333333';
const SET_ID = '44444444-4444-4444-8444-444444444444';
const BRIEF_ID = '55555555-5555-4555-8555-555555555555';
const PLAN_ID = '66666666-6666-4666-8666-666666666666';
const PUB_ID = '77777777-7777-4777-8777-777777777777';

const org: Organisation = {
  id: ORG_ID,
  name: 'Dhaka Loom',
  createdByUserId: OWNER_ID,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const campaign: CampaignDto = {
  id: CAMP_ID,
  organisationId: ORG_ID,
  number: 1,
  name: 'Winter Jamdani Launch',
  stage: 'publishing',
  step: 'live',
  startedAt: '2026-12-01T10:00:00.000Z',
  createdByUserId: OWNER_ID,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

async function mockBaseApis(
  page: Page,
  options: {
    role: 'staff' | 'owner' | 'member';
    metaConnected?: boolean;
    planStatus?: 'approved' | 'client_review';
    published?: { status: 'live' | 'paused' | 'ended'; budgetPoisha: number } | null;
    overlapOnResults?: boolean;
    changedByOthers?: boolean;
  },
) {
  let publishedState = options.published ?? null;
  let metricsItems: Record<string, unknown>[] = [];
  // Like the API: one summary per recorded period, built from its current numbers.
  const insightItems = () =>
    metricsItems.map((row) => ({
      id: row.id,
      organisationId: ORG_ID,
      campaignId: CAMP_ID,
      summary: `Campaign reached ${row.impressions} impressions.`,
      ...(options.role === 'staff' ? { findings: [], recommendations: [] } : {}),
      createdAt: '2026-12-10T10:00:00.000Z',
    }));
  const refuseResults = (route: Route, code: string) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'CONFLICT',
          message: 'Refused by the API',
          details: [{ path: 'periodFrom', message: 'Refused', code }],
          requestId: 'e2e',
        },
      }),
    });

  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        session: {
          id: SESSION_ID,
          userId:
            options.role === 'staff' ? STAFF_ID : options.role === 'owner' ? OWNER_ID : MEMBER_ID,
        },
        user: {
          id: options.role === 'staff' ? STAFF_ID : options.role === 'owner' ? OWNER_ID : MEMBER_ID,
          email: `${options.role}@example.com`,
          name: options.role,
          emailVerified: true,
        },
      }),
    }),
  );

  await page.route('**/api/v1/access-context', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        principalType: options.role === 'staff' ? 'admin' : 'user',
        platformRoleKey: options.role === 'staff' ? 'platform_admin' : null,
        requirePlatformMfa: false,
        mfaRequired: false,
        user: {
          userId:
            options.role === 'staff' ? STAFF_ID : options.role === 'owner' ? OWNER_ID : MEMBER_ID,
          sessionId: SESSION_ID,
          email: `${options.role}@example.com`,
          name: options.role,
          emailVerified: true,
          mfaEnabled: false,
        },
        permissions: options.role === 'staff' ? ['platform:status:read'] : [],
      }),
    }),
  );

  await page.route(`**/api/v1/organisations?page=1&limit=100`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [org],
        pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns?page=1&limit=100`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [campaign],
        pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ organisation: org }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ campaign }),
    }),
  );
  const briefPayload = {
    id: BRIEF_ID,
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: 'approved',
    businessName: 'Dhaka Loom',
    offer: '20% off',
    goal: 'Messages',
    audience: {
      areas: ['Dhaka'],
      ageRange: { min: 22, max: 45 },
      interests: ['Fashion'],
    },
    budget: 500000,
    durationDays: 14,
    keyMessage: 'Handcrafted jamdani',
    tone: 'Warm',
    createdByUserId: STAFF_ID,
    staffApprovedByUserId: STAFF_ID,
    staffApprovedAt: '2026-12-01T10:00:00.000Z',
    clientDecision: 'approved',
    clientDecidedByUserId: OWNER_ID,
    clientDecidedAt: '2026-12-01T10:00:00.000Z',
    clientComment: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/brief`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ brief: briefPayload }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/briefs*`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [briefPayload],
        pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      }),
    }),
  );
  const planPayload = {
    id: PLAN_ID,
    organisationId: ORG_ID,
    campaignId: CAMP_ID,
    version: 1,
    status: options.planStatus ?? 'approved',
    totalPoisha: 500000,
    durationDays: 14,
    allocations: [{ placement: 'facebook_feed', amount: 500000 }],
    expectedResults: {
      messages: { low: 10, high: 25 },
    },
    researchSummary: {
      points: ['Balanced reach'],
      competitorNotes: [],
      assumptions: [],
    },
    createdByUserId: STAFF_ID,
    staffApprovedByUserId: STAFF_ID,
    staffApprovedAt: '2026-12-01T10:00:00.000Z',
    clientDecision: options.planStatus === 'client_review' ? null : 'approved',
    clientDecidedByUserId: options.planStatus === 'client_review' ? null : OWNER_ID,
    clientDecidedAt: options.planStatus === 'client_review' ? null : '2026-12-01T10:00:00.000Z',
    clientComment: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/plan`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ plan: planPayload }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/plans*`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [planPayload],
        pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/creative-sets`, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: SET_ID,
            organisationId: ORG_ID,
            campaignId: CAMP_ID,
            version: 1,
            status: 'approved',
            approvals: [],
            creatives: [
              {
                id: 'aaaaaaaa-1111-4111-8111-111111111111',
                placement: 'feed',
                imageSrc: '/demo/creative-1.png',
                imageAlt: 'Winter Jamdani creative',
                primaryText: 'Handcrafted jamdani sarees.',
                headline: 'Winter Collection',
                callToAction: 'send_message',
                textAlign: 'left',
                scrim: true,
                position: 0,
                variantIndex: 0,
              },
            ],
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        total: 1,
      }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/meta-connection`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        options.metaConnected === false
          ? {
              organisationId: ORG_ID,
              status: 'not_connected',
              adAccountName: null,
              adAccountId: null,
              pageName: null,
              connectedByUserId: null,
              connectedAt: null,
            }
          : {
              organisationId: ORG_ID,
              status: 'connected',
              adAccountName: 'Dhaka Loom Ads',
              adAccountId: 'act_1',
              pageName: 'Dhaka Loom',
              connectedByUserId: OWNER_ID,
              connectedAt: '2026-12-01T10:00:00.000Z',
            },
      ),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/published`, (route) =>
    publishedState
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: PUB_ID,
            organisationId: ORG_ID,
            campaignId: CAMP_ID,
            creativeSetId: SET_ID,
            name: campaign.name,
            status: publishedState.status,
            budgetPoisha: publishedState.budgetPoisha,
            publishedByUserId: STAFF_ID,
            publishedAt: '2026-12-01T10:00:00.000Z',
          }),
        })
      : route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not published' } }),
        }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/publish`, (route) => {
    publishedState = { status: 'live', budgetPoisha: 500000 };
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: PUB_ID,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        creativeSetId: SET_ID,
        name: campaign.name,
        status: 'live',
        budgetPoisha: 500000,
        publishedByUserId: STAFF_ID,
        publishedAt: '2026-12-01T10:00:00.000Z',
      }),
    });
  });
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/pause`, (route) => {
    publishedState = { status: 'paused', budgetPoisha: publishedState?.budgetPoisha ?? 500000 };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: PUB_ID,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        creativeSetId: SET_ID,
        name: campaign.name,
        status: 'paused',
        budgetPoisha: publishedState.budgetPoisha,
        publishedByUserId: STAFF_ID,
        publishedAt: '2026-12-01T10:00:00.000Z',
      }),
    });
  });
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/resume`, (route) => {
    publishedState = { status: 'live', budgetPoisha: publishedState?.budgetPoisha ?? 500000 };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: PUB_ID,
        organisationId: ORG_ID,
        campaignId: CAMP_ID,
        creativeSetId: SET_ID,
        name: campaign.name,
        status: 'live',
        budgetPoisha: publishedState.budgetPoisha,
        publishedByUserId: STAFF_ID,
        publishedAt: '2026-12-01T10:00:00.000Z',
      }),
    });
  });
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/results`, (route) => {
    if (options.overlapOnResults) return refuseResults(route, 'RESULTS_PERIOD_OVERLAPS');
    const body = route.request().postDataJSON() as Record<string, number | string>;
    const row = {
      id: '88888888-8888-4888-8888-888888888888',
      organisationId: ORG_ID,
      campaignId: CAMP_ID,
      periodFrom: body.periodFrom,
      periodTo: body.periodTo,
      spendPoisha: Number(body.spendPoisha),
      impressions: Number(body.impressions),
      clicks: Number(body.clicks),
      messages: Number(body.messages),
      ctr: 5,
      cpcPoisha: 1000,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    };
    metricsItems.push(row);
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(row),
    });
  });
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/results/*`, (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    if (route.request().method() === 'DELETE') {
      metricsItems = metricsItems.filter((row) => row.id !== id);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ deleted: true }),
      });
    }
    if (options.changedByOthers) return refuseResults(route, 'RESULTS_CHANGED_BY_OTHERS');
    const { expectedUpdatedAt, ...numbers } = route.request().postDataJSON();
    expect(expectedUpdatedAt).toBe('2026-12-10T10:00:00.000Z');
    metricsItems = metricsItems.map((row) => (row.id === id ? { ...row, ...numbers } : row));
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(metricsItems.find((row) => row.id === id)),
    });
  });
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/metrics`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: metricsItems }),
    }),
  );
  await page.route(`**/api/v1/organisations/${ORG_ID}/campaigns/${CAMP_ID}/insights`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: insightItems() }),
    }),
  );
}

async function recordResults(page: Page) {
  await page.getByLabel('Period start').fill('2026-12-01');
  await page.getByLabel('Period end').fill('2026-12-10');
  await page.getByLabel('Spend (BDT)').fill('5000');
  await page.getByLabel('Impressions').fill('1000');
  await page.getByLabel('Clicks').fill('50');
  await page.getByLabel('Messages').fill('10');
  await page.getByRole('button', { name: 'Save results' }).click();
  await expect(page.getByText('Results saved.')).toBeVisible();
}

test.describe('campaign Live step', () => {
  test.describe('happy paths', () => {
    test('staff publishes campaign and records results; owner pauses and resumes', async ({
      page,
    }) => {
      await prepareDemo(page, 'tanvir');
      await mockBaseApis(page, { role: 'staff', metaConnected: true, published: null });
      await page.goto(`/admin/campaign?organisation=${ORG_ID}&campaign=${CAMP_ID}&step=live`);

      await expect(page.getByText('Publish checklist')).toBeVisible();
      await page.getByRole('button', { name: 'Publish campaign' }).click();
      await expect(page.getByText('Live', { exact: true }).first()).toBeVisible();

      await page.getByLabel('Period start').fill('2026-12-01');
      await page.getByLabel('Period end').fill('2026-12-10');
      await page.getByLabel('Spend (BDT)').fill('500');
      await page.getByLabel('Impressions').fill('1000');
      await page.getByLabel('Clicks').fill('50');
      await page.getByLabel('Messages').fill('10');
      await page.getByRole('button', { name: 'Save results' }).click();
      await expect(page.getByText('Campaign reached 1000 impressions.')).toBeVisible();

      // Owner pauses and resumes
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await mockBaseApis(page, {
        role: 'owner',
        metaConnected: true,
        published: { status: 'live', budgetPoisha: 500000 },
      });
      await page.goto(`/app/campaigns/${CAMP_ID}?org=${ORG_ID}&step=live`);
      await page.getByRole('button', { name: 'Pause' }).click();
      await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
      await page.getByRole('button', { name: 'Resume' }).click();
      await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    });

    test('staff correct a saved period, then delete it after confirming', async ({ page }) => {
      await prepareDemo(page, 'tanvir');
      await mockBaseApis(page, {
        role: 'staff',
        metaConnected: true,
        published: { status: 'ended', budgetPoisha: 500000 },
      });
      await page.goto(`/admin/campaign?organisation=${ORG_ID}&campaign=${CAMP_ID}&step=live`);
      await recordResults(page);

      await page.getByRole('button', { name: /^Edit results for/ }).click();
      const editDialog = page.getByRole('dialog', { name: 'Edit results' });
      await expect(editDialog.getByLabel('Period start')).toHaveValue('2026-12-01');
      await expect(editDialog.getByLabel('Spend (BDT)')).toHaveValue('5000');
      await expectNoAxeViolations(page);
      await editDialog.getByLabel('Spend (BDT)').fill('500');
      await editDialog.getByLabel('Impressions').fill('2000');
      await editDialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Results corrected.')).toBeVisible();
      await expect(editDialog).toHaveCount(0);
      await expect(page.getByText(/500\.00/)).toBeVisible();
      await expect(page.getByText('Campaign reached 2000 impressions.')).toBeVisible();

      await page.getByRole('button', { name: /^Delete results for/ }).click();
      const deleteDialog = page.getByRole('dialog', { name: 'Delete these results?' });
      await deleteDialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByText('Campaign reached 2000 impressions.')).toBeVisible();
      await page.getByRole('button', { name: /^Delete results for/ }).click();
      await deleteDialog.getByRole('button', { name: 'Yes, delete results' }).click();
      await expect(page.getByText('Results deleted.')).toBeVisible();
      await expect(page.getByText('No results recorded yet')).toBeVisible();
      await expect(page.getByText('Ended', { exact: true })).toBeVisible();
    });
  });

  test.describe('edge cases', () => {
    test('plain member has no Pause, Resume, or End buttons and fits 375px width', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await prepareDemo(page, 'farzana');
      await mockBaseApis(page, {
        role: 'member',
        metaConnected: true,
        published: { status: 'live', budgetPoisha: 500000 },
      });
      await page.goto(`/app/campaigns/${CAMP_ID}?org=${ORG_ID}&step=live`);

      await expect(
        page.getByRole('heading', { name: 'Winter Jamdani Launch' }).first(),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Resume' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'End campaign' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /results for/ })).toHaveCount(0);
      expect(await horizontalOverflow(page)).toBe(0);
    });
  });

  test.describe('error cases', () => {
    test('an edit that a colleague was faster with keeps the typed numbers and says why', async ({
      page,
    }) => {
      await prepareDemo(page, 'tanvir');
      await mockBaseApis(page, {
        role: 'staff',
        metaConnected: true,
        published: { status: 'live', budgetPoisha: 500000 },
        changedByOthers: true,
      });
      await page.goto(`/admin/campaign?organisation=${ORG_ID}&campaign=${CAMP_ID}&step=live`);
      await recordResults(page);
      await page.getByRole('button', { name: /^Edit results for/ }).click();
      const editDialog = page.getByRole('dialog', { name: 'Edit results' });
      await editDialog.getByLabel('Messages').fill('12');
      await editDialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(editDialog.getByRole('alert')).toContainText('Someone else changed');
      await expect(editDialog.getByLabel('Messages')).toHaveValue('12');
    });

    test('disables Publish when Meta is not connected and hides unapproved budget', async ({
      page,
    }) => {
      await prepareDemo(page, 'tanvir');
      await mockBaseApis(page, {
        role: 'staff',
        metaConnected: false,
        planStatus: 'client_review',
        published: null,
      });
      await page.goto(`/admin/campaign?organisation=${ORG_ID}&campaign=${CAMP_ID}&step=live`);

      await expect(page.getByRole('button', { name: 'Publish campaign' })).toBeDisabled();
      await expect(page.getByText(/Complete before publishing:/)).toBeVisible();
      await expect(page.getByText('—')).toBeVisible();
    });

    test('refuses blank numbers, clicks above impressions, and overlapping dates', async ({
      page,
    }) => {
      await prepareDemo(page, 'tanvir');
      await mockBaseApis(page, {
        role: 'staff',
        metaConnected: true,
        published: { status: 'live', budgetPoisha: 500000 },
        overlapOnResults: true,
      });
      await page.goto(`/admin/campaign?organisation=${ORG_ID}&campaign=${CAMP_ID}&step=live`);

      await page.getByLabel('Period start').fill('2026-12-01');
      await page.getByLabel('Period end').fill('2026-12-10');
      await page.getByRole('button', { name: 'Save results' }).click();
      await expect(page.locator('form').getByRole('alert')).toContainText('non-negative');

      await page.getByLabel('Spend (BDT)').fill('100');
      await page.getByLabel('Impressions').fill('50');
      await page.getByLabel('Clicks').fill('60');
      await page.getByLabel('Messages').fill('5');
      await page.getByRole('button', { name: 'Save results' }).click();
      await expect(page.locator('form').getByRole('alert')).toContainText(
        'Clicks cannot be greater',
      );

      await page.getByLabel('Clicks').fill('10');
      await page.getByLabel('Spend (BDT)').fill('100000000');
      await page.getByRole('button', { name: 'Save results' }).click();
      await expect(page.locator('form').getByRole('alert')).toContainText('too large');

      await page.getByLabel('Spend (BDT)').fill('100');
      await page.getByRole('button', { name: 'Save results' }).click();
      await expect(page.locator('form').getByRole('alert')).toContainText('overlap results');
    });
  });
});
