import type { CampaignDto, Organisation } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  startAs,
} from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const ORG_B_ID = '22222222-2222-4222-8222-222222222222';
const CAMP_1_ID = '33333333-3333-4333-8333-333333333333';
const CAMP_2_ID = '44444444-4444-4444-8444-444444444444';
const CAMP_3_ID = '55555555-5555-4555-8555-555555555555';

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeOrg(id: string, name: string): Organisation {
  return {
    id,
    name,
    createdByUserId: USER_ID,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function makeCampaign(
  id: string,
  organisationId: string,
  name: string,
  stage: CampaignDto['stage'],
  step: CampaignDto['step'],
  overrides: Partial<CampaignDto> = {},
): CampaignDto {
  return {
    id,
    organisationId,
    number: 1,
    name,
    stage,
    step,
    startedAt: '2026-12-10T10:00:00.000Z',
    createdByUserId: USER_ID,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

async function mockAdminCampaignEndpoints(
  page: Page,
  organisations: readonly Organisation[],
  campaignsByOrg: Record<string, readonly CampaignDto[]>,
) {
  await page.route('**/api/v1/organisations?*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: organisations,
        pagination: {
          page: 1,
          limit: 100,
          total: organisations.length,
          totalPages: organisations.length === 0 ? 0 : 1,
        },
      }),
    });
  });

  for (const org of organisations) {
    const items = campaignsByOrg[org.id] ?? [];
    await page.route(`**/api/v1/organisations/${org.id}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ organisation: org }),
      });
    });
    await page.route(`**/api/v1/organisations/${org.id}/campaigns?*`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items,
          pagination: {
            page: 1,
            limit: 100,
            total: items.length,
            totalPages: items.length === 0 ? 0 : 1,
          },
        }),
      });
    });
    await page.route(`**/api/v1/organisations/${org.id}/creative-board`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          products: [],
          backgrounds: [],
          ideas: [],
          folders: [],
          selectedIdeaId: null,
        }),
      });
    });
    for (const campaign of items) {
      await page.route(
        `**/api/v1/organisations/${org.id}/campaigns/${campaign.id}`,
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ campaign }),
          });
        },
      );
      await page.route(
        `**/api/v1/organisations/${org.id}/campaigns/${campaign.id}/creative-sets`,
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ items: [], total: 0 }),
          });
        },
      );
    }
  }
}

async function approveBriefAndPlanViaApi(
  staffPage: Page,
  clientPage: Page,
  orgId: string,
  campaignId: string,
) {
  const factPatch = await staffPage.request.patch(`/api/v1/organisations/${orgId}/client-facts`, {
    headers: ORIGIN_HEADER,
    data: {
      primaryOffer: 'Eid celebration cakes',
      primaryObjective: 'Increase inbox orders',
      location: 'Dhanmondi, Banani',
      totalBudget: 3_000_000,
      targetDuration: '14 days',
    },
  });
  expect(factPatch.ok()).toBe(true);

  const genBrief = await staffPage.request.post(`/api/v1/organisations/${orgId}/briefs`, {
    headers: ORIGIN_HEADER,
    data: { campaignId },
  });
  expect(genBrief.status()).toBe(201);
  const { brief } = (await genBrief.json()) as { brief: { id: string } };

  expect(
    (
      await staffPage.request.post(`/api/v1/organisations/${orgId}/briefs/${brief.id}/approve`, {
        headers: ORIGIN_HEADER,
        data: {},
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await clientPage.request.post(`/api/v1/organisations/${orgId}/briefs/${brief.id}/approve`, {
        headers: ORIGIN_HEADER,
        data: {},
      })
    ).status(),
  ).toBe(200);

  const genPlan = await staffPage.request.post(`/api/v1/organisations/${orgId}/plans`, {
    headers: ORIGIN_HEADER,
    data: { campaignId },
  });
  expect(genPlan.status()).toBe(201);
  const { plan } = (await genPlan.json()) as { plan: { id: string } };

  expect(
    (
      await staffPage.request.post(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
        headers: ORIGIN_HEADER,
        data: { internalOnly: true },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await staffPage.request.post(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
        headers: ORIGIN_HEADER,
        data: {},
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await clientPage.request.post(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
        headers: ORIGIN_HEADER,
        data: {},
      })
    ).status(),
  ).toBe(200);
}

test.describe('happy paths', () => {
  test('admin sees a newly created client campaign from the real API and opens its four-step workspace with empty states', async ({
    page,
    context,
  }) => {
    const suffix = uniqueSuffix();
    const orgName = `Admin View Bakery ${suffix}`;
    const campaignName = `Eid Launch ${suffix}`;
    const clientPage = await context.newPage();

    try {
      const signUpRes = await clientPage.request.post(
        'http://localhost:3100/api/auth/sign-up/email',
        {
          headers: ORIGIN_HEADER,
          data: {
            name: `Owner ${suffix}`,
            email: `owner-${suffix}@e2e.alias.local`,
            password: E2E_PASSWORD,
          },
        },
      );
      expect(signUpRes.ok()).toBe(true);

      const orgRes = await clientPage.request.post('http://localhost:3100/api/v1/organisations', {
        headers: ORIGIN_HEADER,
        data: { name: orgName },
      });
      expect(orgRes.status()).toBe(201);
      const { organisation } = (await orgRes.json()) as { organisation: Organisation };

      const campRes = await clientPage.request.post(
        `http://localhost:3100/api/v1/organisations/${organisation.id}/campaigns`,
        {
          headers: ORIGIN_HEADER,
          data: { name: campaignName },
        },
      );
      expect(campRes.status()).toBe(201);
    } finally {
      await clientPage.close();
    }

    await startAs(page, 'tanvir');
    await page.goto('/admin/campaign');
    await expect(pageHeading(page, 'Campaign')).toBeVisible();

    await page.getByLabel('Search campaigns or clients').fill(campaignName);
    const link = page.getByRole('link', { name: campaignName, exact: true });
    await expect(link).toBeVisible();
    await link.click();

    await expect(page).toHaveURL(
      /\/admin\/campaign\?organisation=[0-9a-f-]{36}&campaign=[0-9a-f-]{36}/,
    );
    await expect(pageHeading(page, campaignName)).toBeVisible();

    // Exactly four steps: Brief, Budget, Creatives, Live
    await expect(page.locator('ol li button')).toHaveCount(4);
    await expect(page.locator('[aria-current="step"]')).toContainText('Brief');
    await expect(page.getByText('No brief yet')).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Kanchan Bake House');
    await expect(page.getByRole('main')).not.toContainText('৳30,000');

    await page.getByRole('button', { name: /Budget/ }).click();
    await expect(page.getByText('No budget plan yet')).toBeVisible();

    await page.getByRole('button', { name: /Creatives/ }).click();
    await expect(page.getByText('No creatives yet')).toBeVisible();

    await page.getByRole('button', { name: /Live/ }).click();
    await expect(page.getByText('Publish checklist')).toBeVisible();
  });

  test('admin lists campaigns across multiple clients and opening a creatives campaign lands on Creatives', async ({
    page,
  }) => {
    const orgA = makeOrg(ORG_A_ID, 'Alpha Foods');
    const orgB = makeOrg(ORG_B_ID, 'Beta Crafts');
    const campA = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Alpha Brief Run', 'brief', 'brief');
    const campB = makeCampaign(
      CAMP_2_ID,
      ORG_B_ID,
      'Beta Creatives Run',
      'creatives',
      'creatives',
      {
        startedAt: '2026-12-12T10:00:00.000Z',
      },
    );

    await startAs(page, 'tanvir');
    await mockAdminCampaignEndpoints(page, [orgA, orgB], {
      [ORG_A_ID]: [campA],
      [ORG_B_ID]: [campB],
    });

    await page.goto('/admin/campaign');
    await expect(page.getByRole('link', { name: 'Alpha Brief Run', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Beta Creatives Run', exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Beta Creatives Run', exact: true }).click();
    await expect(pageHeading(page, 'Beta Creatives Run')).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toContainText('Creatives');
    await expect(page.getByText('No creatives yet')).toBeVisible();
  });

  test('creatives and board persist on the real API through generate, edit, send, request changes, and v2 approval', async ({
    page,
    browser,
  }) => {
    const suffix = uniqueSuffix();
    const orgName = `Creatives API Bakery ${suffix}`;
    const campaignName = `Creatives API Run ${suffix}`;
    const clientContext = await browser.newContext();
    const clientPage = await clientContext.newPage();

    let orgId = '';
    let campaignId = '';
    try {
      const signUpRes = await clientPage.request.post(
        'http://localhost:3100/api/auth/sign-up/email',
        {
          headers: ORIGIN_HEADER,
          data: {
            name: `Owner ${suffix}`,
            email: `creatives-owner-${suffix}@e2e.alias.local`,
            password: E2E_PASSWORD,
          },
        },
      );
      expect(signUpRes.ok()).toBe(true);

      const orgRes = await clientPage.request.post('http://localhost:3100/api/v1/organisations', {
        headers: ORIGIN_HEADER,
        data: { name: orgName },
      });
      expect(orgRes.status()).toBe(201);
      orgId = ((await orgRes.json()) as { organisation: Organisation }).organisation.id;

      const campRes = await clientPage.request.post(
        `http://localhost:3100/api/v1/organisations/${orgId}/campaigns`,
        {
          headers: ORIGIN_HEADER,
          data: { name: campaignName },
        },
      );
      expect(campRes.status()).toBe(201);
      campaignId = ((await campRes.json()) as { campaign: CampaignDto }).campaign.id;

      // Staff approves brief + plan via API, creates a board asset, generates creatives v1, edits copy, and sends to client.
      await startAs(page, 'tanvir');
      await approveBriefAndPlanViaApi(page, clientPage, orgId, campaignId);
      await page.goto(
        `/admin/campaign?organisation=${orgId}&campaign=${campaignId}&step=creatives`,
      );
      await expect(page.getByText('No creatives yet')).toBeVisible();

      const tinyPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
        0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f,
        0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00,
        0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
        0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
      ]);

      const boxes = page.getByRole('region', { name: 'Creative assets and final ad' });
      await boxes.getByRole('button', { name: 'Add' }).first().click();
      const assetDialog = page.getByRole('dialog', { name: 'Add product image' });
      await assetDialog.getByLabel('Image name').fill('Eid Cake');

      // Edge/error upload checks: too large, spoofed wrong type, and storage down with Retry.
      const tooLarge = Buffer.alloc(4 * 1024 * 1024 + 1, 0);
      tinyPng.copy(tooLarge);
      await assetDialog.getByLabel('Upload image').setInputFiles({
        name: 'huge.png',
        mimeType: 'image/png',
        buffer: tooLarge,
      });
      await expect(assetDialog.getByText('Image must be 4 MB or smaller.')).toBeVisible();

      await assetDialog.getByLabel('Upload image').setInputFiles({
        name: 'fake.png',
        mimeType: 'image/png',
        buffer: Buffer.from('<html>not an image</html>'),
      });
      await expect(
        assetDialog.getByText('Only valid JPEG, PNG, and WebP images are allowed.'),
      ).toBeVisible();

      let failOnce = true;
      await page.route(`**/api/v1/organisations/${orgId}/media`, async (route) => {
        if (failOnce && route.request().method() === 'POST') {
          failOnce = false;
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
              error: {
                code: 'SERVICE_UNAVAILABLE',
                message: 'Image storage is temporarily unavailable.',
                requestId: 'e2e-retry',
              },
            }),
          });
          return;
        }
        await route.continue();
      });

      await assetDialog.getByLabel('Upload image').setInputFiles({
        name: 'eid-cake.png',
        mimeType: 'image/png',
        buffer: tinyPng,
      });
      await expect(
        assetDialog.getByText('Image storage is unavailable right now. Please try again.'),
      ).toBeVisible();
      await assetDialog.getByRole('button', { name: 'Retry' }).click();
      await expect(assetDialog.locator('img[src^="/api/v1/organisations/"]')).toBeVisible();
      await assetDialog.getByRole('button', { name: 'Save' }).click();
      await expect(boxes.getByText('Eid Cake')).toBeVisible();

      await page.getByRole('button', { name: 'Generate creatives' }).click();
      await expect(page.getByRole('heading', { name: 'Creatives v1' })).toBeVisible();
      await expect(
        page.getByRole('list', { name: 'Creatives v1' }).getByText(orgName).first(),
      ).toBeVisible();
      await expect(
        page
          .getByRole('list', { name: 'Creatives v1' })
          .locator('img[src="/demo/creative-placeholder.svg"]')
          .first(),
      ).toBeVisible();
      await page.reload();
      await expect(boxes.getByText('Eid Cake')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Creatives v1' })).toBeVisible();

      await page.getByRole('button', { name: 'Edit copy & style' }).first().click();
      const editDialog = page.getByRole('dialog', { name: 'Edit creative copy and style' });

      let releaseUpload!: () => void;
      const uploadStarted = new Promise<void>((resolve) => {
        releaseUpload = resolve;
      });
      await page.route(`**/api/v1/organisations/${orgId}/media`, async (route) => {
        if (route.request().method() === 'POST') {
          await uploadStarted;
        }
        await route.continue();
      });

      await editDialog.getByLabel('Upload image').setInputFiles({
        name: 'creative-upload.png',
        mimeType: 'image/png',
        buffer: tinyPng,
      });
      await expect(editDialog.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      releaseUpload();
      await expect(editDialog.locator('img[src^="/api/v1/organisations/"]')).toBeVisible();
      await page.unroute(`**/api/v1/organisations/${orgId}/media`);
      // Uploading a new image clears the previous alt text and requires entering new alt text.
      await expect(editDialog.getByLabel('Image alt text')).toHaveValue('');
      await editDialog.getByLabel('Headline').fill('Fresh Eid Cakes');
      await editDialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(editDialog.getByText('Enter alt text for the image.')).toBeVisible();

      await editDialog.getByLabel('Image alt text').fill('Uploaded Eid cake ad photo');
      await editDialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(
        page.getByRole('list', { name: 'Creatives v1' }).getByText('Fresh Eid Cakes'),
      ).toBeVisible();
      await expect(
        page
          .getByRole('list', { name: 'Creatives v1' })
          .locator('img[src^="/api/v1/organisations/"]')
          .first(),
      ).toBeVisible();

      await page.getByRole('button', { name: 'Send to client' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
      await expect(
        page.getByText('Waiting for the client to approve the creatives.'),
      ).toBeVisible();

      // Client requests changes -> v2 created in staff_review.
      await clientPage.goto(`/app/campaigns/${campaignId}?org=${orgId}&step=creatives`);
      await expect(
        clientPage.getByRole('list', { name: 'Your creatives' }).getByText('Fresh Eid Cakes'),
      ).toBeVisible();
      await expect(
        clientPage
          .getByRole('list', { name: 'Your creatives' })
          .locator('img[src^="/api/v1/organisations/"]')
          .first(),
      ).toBeVisible();
      await clientPage.getByRole('button', { name: 'Request changes' }).click();
      const changeDialog = clientPage.getByRole('dialog', {
        name: 'Request changes to your creatives',
      });
      await changeDialog
        .getByLabel('What would you like changed?')
        .fill('Highlight same-day delivery');
      await changeDialog.getByRole('button', { name: 'Send request' }).click();
      await expect(
        clientPage.getByText(
          'We are making your ads and checking them. We will tell you in your chat when they are ready.',
        ),
      ).toBeVisible();

      // Staff sees v2 answering client feedback, sends v2 to client; client approves all.
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Creatives v2' })).toBeVisible();
      await expect(
        page.getByText('Answering client feedback: Highlight same-day delivery'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Send to client' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();

      await clientPage.reload();
      await expect(clientPage.getByRole('button', { name: 'Approve all' })).toBeVisible();
      await clientPage.getByRole('button', { name: 'Approve all' }).click();
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Approve all' }).click();
      await expect(clientPage.getByRole('button', { name: 'See your next step' })).toBeVisible();
    } finally {
      await clientContext.close();
    }
  });
});

test.describe('edge cases', () => {
  test('filters by client and stage, shows empty state on combined mismatch, and clears filters', async ({
    page,
  }) => {
    const orgA = makeOrg(ORG_A_ID, 'Alpha Foods');
    const orgB = makeOrg(ORG_B_ID, 'Beta Crafts');
    const campA = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Alpha Brief Run', 'brief', 'brief');
    const campB = makeCampaign(CAMP_2_ID, ORG_B_ID, 'Beta Live Run', 'live', 'live');

    await startAs(page, 'tanvir');
    await mockAdminCampaignEndpoints(page, [orgA, orgB], {
      [ORG_A_ID]: [campA],
      [ORG_B_ID]: [campB],
    });

    await page.goto('/admin/campaign');
    await expect(page.getByText('2 Campaigns')).toBeVisible();

    // Filter by client
    await page.getByRole('combobox', { name: 'Filter by client' }).click();
    await page.getByRole('option', { name: 'Alpha Foods' }).click();
    await expect(page.getByRole('link', { name: 'Alpha Brief Run', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Beta Live Run', exact: true })).toHaveCount(0);

    // Filter by mismatched stage -> empty state + Clear filters
    await page.getByRole('combobox', { name: 'Filter by stage' }).click();
    await page.getByRole('option', { name: 'Live' }).click();
    await expect(page.getByText('No campaigns match your filters.')).toBeVisible();

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByText('2 Campaigns')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Beta Live Run', exact: true })).toBeVisible();
  });

  test('loads multi-page organisations and campaigns and handles empty organisation list', async ({
    page,
  }) => {
    const orgA = makeOrg(ORG_A_ID, 'Page One Foods');
    const orgB = makeOrg(ORG_B_ID, 'Page Two Crafts');
    const camp1 = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Page One Campaign', 'brief', 'brief', {
      number: 1,
    });
    const camp2 = makeCampaign(CAMP_2_ID, ORG_A_ID, 'Page Two Campaign', 'plan', 'budget', {
      number: 2,
    });
    const camp3 = makeCampaign(CAMP_3_ID, ORG_B_ID, 'Second Org Campaign', 'live', 'live', {
      number: 1,
    });

    await startAs(page, 'tanvir');
    await page.route('**/api/v1/organisations?page=1&limit=100', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [orgA],
          pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
        }),
      });
    });
    await page.route('**/api/v1/organisations?page=2&limit=100', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [orgB],
          pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
        }),
      });
    });
    await page.route(
      `**/api/v1/organisations/${ORG_A_ID}/campaigns?page=1&limit=100`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [camp1],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          }),
        });
      },
    );
    await page.route(
      `**/api/v1/organisations/${ORG_A_ID}/campaigns?page=2&limit=100`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [camp2],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          }),
        });
      },
    );
    await page.route(
      `**/api/v1/organisations/${ORG_B_ID}/campaigns?page=1&limit=100`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [camp3],
            pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
          }),
        });
      },
    );

    await page.goto('/admin/campaign');
    await expect(page.getByText('3 Campaigns')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Page One Campaign', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Page Two Campaign', exact: true })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Second Org Campaign', exact: true }),
    ).toBeVisible();

    await page.unrouteAll();
    await mockAdminCampaignEndpoints(page, [], {});
    await page.goto('/admin/campaign');
    await expect(page.getByText('No campaigns yet')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on /admin/campaign list and workspace in ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const org = makeOrg(ORG_A_ID, 'Accessible Studio');
      const campaign = makeCampaign(
        CAMP_1_ID,
        ORG_A_ID,
        'Accessible Admin Launch',
        'brief',
        'brief',
      );

      await startAs(page, 'tanvir');
      await mockAdminCampaignEndpoints(page, [org], { [ORG_A_ID]: [campaign] });

      await page.goto('/admin/campaign');
      await expect(
        page.getByRole('link', { name: 'Accessible Admin Launch', exact: true }),
      ).toBeVisible();
      await expectNoAxeViolations(page);

      await page.goto(`/admin/campaign?organisation=${ORG_A_ID}&campaign=${CAMP_1_ID}`);
      await expect(pageHeading(page, 'Accessible Admin Launch')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test('at 375px mobile /admin/campaign list and workspace have no horizontal overflow', async ({
    page,
  }) => {
    const org = makeOrg(ORG_A_ID, 'Mobile Bakery');
    const campaign = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Mobile Launch Campaign', 'plan', 'budget');

    await page.setViewportSize({ width: 375, height: 812 });
    await startAs(page, 'tanvir');
    await mockAdminCampaignEndpoints(page, [org], { [ORG_A_ID]: [campaign] });

    await page.goto('/admin/campaign');
    await expect(
      page.getByRole('link', { name: 'Mobile Launch Campaign', exact: true }),
    ).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await page.goto(`/admin/campaign?organisation=${ORG_A_ID}&campaign=${CAMP_1_ID}`);
    await expect(pageHeading(page, 'Mobile Launch Campaign')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('Campaign in the client list opens the campaign list for that client only', async ({
    page,
  }) => {
    const orgA = makeOrg(ORG_A_ID, 'Link Bakery');
    const orgB = makeOrg(ORG_B_ID, 'Other Studio');
    await startAs(page, 'tanvir');
    await mockAdminCampaignEndpoints(page, [orgA, orgB], {
      [ORG_A_ID]: [makeCampaign(CAMP_1_ID, ORG_A_ID, 'Bakery Launch', 'brief', 'brief')],
      [ORG_B_ID]: [makeCampaign(CAMP_2_ID, ORG_B_ID, 'Studio Launch', 'brief', 'brief')],
    });

    await page.goto('/admin/clients');
    await page.getByRole('link', { name: 'Open campaign for Link Bakery' }).click();
    await expect(page).toHaveURL(`/admin/campaign?organisation=${ORG_A_ID}`);
    await expect(page.getByRole('link', { name: 'Bakery Launch', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Studio Launch', exact: true })).toHaveCount(0);

    // An unknown client shows every campaign instead of an empty list.
    await page.goto('/admin/campaign?organisation=no-such-client');
    await expect(page.getByRole('link', { name: 'Studio Launch', exact: true })).toBeVisible();
  });

  test('fresh campaign without approved budget plan disables Generate creatives with reason and keeps client Creatives locked', async ({
    page,
    browser,
  }) => {
    const suffix = uniqueSuffix();
    const clientContext = await browser.newContext();
    const clientPage = await clientContext.newPage();

    try {
      const signUpRes = await clientPage.request.post(
        'http://localhost:3100/api/auth/sign-up/email',
        {
          headers: ORIGIN_HEADER,
          data: {
            name: `Locked Owner ${suffix}`,
            email: `locked-creatives-${suffix}@e2e.alias.local`,
            password: E2E_PASSWORD,
          },
        },
      );
      expect(signUpRes.ok()).toBe(true);

      const orgRes = await clientPage.request.post('http://localhost:3100/api/v1/organisations', {
        headers: ORIGIN_HEADER,
        data: { name: `Locked Creatives Bakery ${suffix}` },
      });
      expect(orgRes.status()).toBe(201);
      const orgId = ((await orgRes.json()) as { organisation: Organisation }).organisation.id;

      const campRes = await clientPage.request.post(
        `http://localhost:3100/api/v1/organisations/${orgId}/campaigns`,
        {
          headers: ORIGIN_HEADER,
          data: { name: `Locked Creatives Run ${suffix}` },
        },
      );
      expect(campRes.status()).toBe(201);
      const campaignId = ((await campRes.json()) as { campaign: CampaignDto }).campaign.id;

      await startAs(page, 'tanvir');
      await page.goto(
        `/admin/campaign?organisation=${orgId}&campaign=${campaignId}&step=creatives`,
      );
      const generateButton = page.getByRole('button', { name: 'Generate creatives' });
      await expect(page.getByText('No creatives yet')).toHaveText('No creatives yet');
      await expect(
        page.getByText('Approve the campaign budget plan first before generating creatives.'),
      ).toHaveText('Approve the campaign budget plan first before generating creatives.');
      await expect(generateButton).toBeDisabled();
      await expect(generateButton).toHaveAccessibleDescription(
        'Approve the campaign budget plan first before generating creatives.',
      );

      await clientPage.goto(`/app/campaigns/${campaignId}?org=${orgId}&step=creatives`);
      await expect(clientPage.getByText('No creatives yet')).toHaveText('No creatives yet');
      await expect(
        clientPage.getByText(
          'Once your budget plan is approved, Alias will create your Facebook and Instagram ad previews here.',
        ),
      ).toHaveText(
        'Once your budget plan is approved, Alias will create your Facebook and Instagram ad previews here.',
      );
    } finally {
      await clientContext.close();
    }
  });
});

test.describe('error cases', () => {
  test('unknown or invalid campaign id shows Page not found', async ({ page }) => {
    await startAs(page, 'tanvir');
    await page.goto('/admin/campaign?campaign=not-a-uuid');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();

    await page.route(`**/api/v1/organisations/${ORG_A_ID}`, async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ error: { message: 'Not found' } }),
      });
    });
    await page.route(
      `**/api/v1/organisations/${ORG_A_ID}/campaigns/${CAMP_1_ID}`,
      async (route) => {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Not found' } }),
        });
      },
    );
    await page.goto(`/admin/campaign?organisation=${ORG_A_ID}&campaign=${CAMP_1_ID}`);
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
  });

  test('API 500 shows error state with working retry on both list and workspace', async ({
    page,
  }) => {
    const org = makeOrg(ORG_A_ID, 'Retry Studio');
    const campaign = makeCampaign(CAMP_1_ID, ORG_A_ID, 'Retry Campaign', 'brief', 'brief');

    await startAs(page, 'tanvir');
    let failList = true;
    await page.route('**/api/v1/organisations?*', async (route) => {
      if (failList) {
        failList = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Server error' } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [org],
          pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
        }),
      });
    });
    await page.route(`**/api/v1/organisations/${ORG_A_ID}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ organisation: org }),
      });
    });
    await page.route(`**/api/v1/organisations/${ORG_A_ID}/campaigns?*`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [campaign],
          pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
        }),
      });
    });

    await page.goto('/admin/campaign');
    await expect(page.getByText("We couldn't load campaigns.")).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: 'Retry Campaign', exact: true })).toBeVisible();

    let failWorkspace = true;
    await page.route(
      `**/api/v1/organisations/${ORG_A_ID}/campaigns/${CAMP_1_ID}`,
      async (route) => {
        if (failWorkspace) {
          failWorkspace = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: { message: 'Server error' } }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ campaign }),
        });
      },
    );

    await page.goto(`/admin/campaign?organisation=${ORG_A_ID}&campaign=${CAMP_1_ID}`);
    await expect(page.getByText("We couldn't load this campaign.")).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(pageHeading(page, 'Retry Campaign')).toBeVisible();
  });

  test('API 409 on Generate creatives shows a clean message', async ({ page }) => {
    const org = makeOrg(ORG_A_ID, 'Conflict Creatives Studio');
    const campaign = makeCampaign(
      CAMP_1_ID,
      ORG_A_ID,
      'Conflict Creatives Campaign',
      'creatives',
      'creatives',
    );

    await startAs(page, 'tanvir');
    await mockAdminCampaignEndpoints(page, [org], { [ORG_A_ID]: [campaign] });
    await page.route(
      `**/api/v1/organisations/${ORG_A_ID}/campaigns/${CAMP_1_ID}/creative-sets/generate`,
      async (route) => {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'CONFLICT',
              message: 'A creative set can only be generated after the budget plan is approved.',
            },
          }),
        });
      },
    );

    await page.goto(
      `/admin/campaign?organisation=${ORG_A_ID}&campaign=${CAMP_1_ID}&step=creatives`,
    );
    await page.getByRole('button', { name: 'Generate creatives' }).click();
    await expect(
      page.getByText('Creatives can only be generated once after the budget plan is approved.'),
    ).toHaveText('Creatives can only be generated once after the budget plan is approved.');
  });
});
