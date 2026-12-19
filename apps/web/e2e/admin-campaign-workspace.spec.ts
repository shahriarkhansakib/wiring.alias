import type { CampaignDto, Organisation } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  prepareDemo,
} from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function createClientOrgAndCampaign(
  page: Page,
  input: { orgName: string; campaignName: string },
): Promise<{ organisation: Organisation; campaign: CampaignDto }> {
  const browser = page.context().browser();
  if (!browser) {
    throw new Error('Browser instance unavailable');
  }
  const ctx = await browser.newContext();
  try {
    const suffix = uniqueSuffix();
    const signUpRes = await ctx.request.post('http://localhost:3100/api/auth/sign-up/email', {
      headers: ORIGIN_HEADER,
      data: {
        name: `Client ${suffix}`,
        email: `client-${suffix}@e2e.alias.local`,
        password: E2E_PASSWORD,
      },
    });
    expect(signUpRes.ok()).toBe(true);

    const orgRes = await ctx.request.post('http://localhost:3100/api/v1/organisations', {
      headers: ORIGIN_HEADER,
      data: { name: input.orgName },
    });
    expect(orgRes.status()).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: Organisation };

    const campRes = await ctx.request.post(
      `http://localhost:3100/api/v1/organisations/${organisation.id}/campaigns`,
      {
        headers: ORIGIN_HEADER,
        data: { name: input.campaignName },
      },
    );
    expect(campRes.status()).toBe(201);
    const { campaign } = (await campRes.json()) as { campaign: CampaignDto };

    return { organisation, campaign };
  } finally {
    await ctx.close();
  }
}

function makeFixtureOrg(id: string, name: string): Organisation {
  return {
    id,
    name,
    createdByUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function makeFixtureCampaign(
  id: string,
  organisationId: string,
  name: string,
  stage: CampaignDto['stage'],
  step: CampaignDto['step'],
  number = 1,
  startedAt = '2026-12-10T10:00:00.000Z',
): CampaignDto {
  return {
    id,
    organisationId,
    number,
    name,
    stage,
    step,
    startedAt,
    createdByUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    createdAt: startedAt,
    updatedAt: startedAt,
  };
}

test.describe('happy paths', () => {
  test('admin sees campaigns across all clients on /admin/campaign with no demo content', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const first = await createClientOrgAndCampaign(page, {
      orgName: `Sylhet Tea Co ${suffix}`,
      campaignName: `Winter Tea Launch ${suffix}`,
    });
    const second = await createClientOrgAndCampaign(page, {
      orgName: `Khulna Honey ${suffix}`,
      campaignName: `Sundarbans Jar Promo ${suffix}`,
    });

    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/campaign');

    await expect(pageHeading(page, 'Campaign')).toBeVisible();
    await expect(page.getByRole('link', { name: first.campaign.name, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: second.campaign.name, exact: true })).toBeVisible();
    await expect(page.getByText(first.organisation.name)).toBeVisible();
    await expect(page.getByText(second.organisation.name)).toBeVisible();

    const main = page.getByRole('main');
    await expect(main).not.toContainText('Tariqul Alam');
    await expect(main).not.toContainText('Dhaka Craft Leather');
    await expect(main).not.toContainText('Kanchan Bake House');
  });

  test('opening a campaign lands on its current step and shows empty states with no demo content', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const created = await createClientOrgAndCampaign(page, {
      orgName: `Rajshahi Silk ${suffix}`,
      campaignName: `Eid Silk Drop ${suffix}`,
    });

    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/campaign');
    await page.getByRole('link', { name: created.campaign.name, exact: true }).click();

    await expect(page).toHaveURL(
      `/admin/campaign?organisation=${created.organisation.id}&campaign=${created.campaign.id}`,
    );
    await expect(pageHeading(page, created.campaign.name)).toBeVisible();
    await expect(page.getByText(created.organisation.name, { exact: true })).toBeVisible();

    // Lands on Brief step (default stage for a new campaign) with clean empty state.
    await expect(page.getByText('No brief yet', { exact: true })).toBeVisible();

    // Switching steps updates URL and shows each clean empty state without demo content.
    await page.getByRole('button', { name: /Budget/ }).click();
    await expect(page.getByText('No budget plan yet', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Creatives/ }).click();
    await expect(page.getByText('No creatives yet', { exact: true })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Custom Birthday Cake');

    await page.getByRole('button', { name: /Live/ }).click();
    await expect(page.getByText('Not ready to publish yet', { exact: true })).toBeVisible();
  });

  test('opening a campaign at the creatives stage lands directly on the Creatives step', async ({
    page,
  }) => {
    const orgId = '11111111-1111-4111-8111-111111111111';
    const campaignId = '22222222-2222-4222-8222-222222222222';
    const org = makeFixtureOrg(orgId, 'Barishal Crafts');
    const campaign = makeFixtureCampaign(
      campaignId,
      orgId,
      'Monsoon Craft Fair',
      'creatives',
      'creatives',
    );

    await prepareDemo(page, 'tanvir');
    await page.route(`**/api/v1/organisations/${orgId}`, (route) =>
      route.fulfill({ json: { organisation: org } }),
    );
    await page.route(`**/api/v1/organisations/${orgId}/campaigns/${campaignId}`, (route) =>
      route.fulfill({ json: { campaign } }),
    );

    await page.goto(`/admin/campaign?organisation=${orgId}&campaign=${campaignId}`);
    await expect(pageHeading(page, 'Monsoon Craft Fair')).toBeVisible();
    await expect(page.getByText('No creatives yet', { exact: true })).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('filter by client and by stage, including empty result and clear filters', async ({
    page,
  }) => {
    const org1 = makeFixtureOrg('11111111-1111-4111-8111-111111111111', 'Bogra Dairy');
    const org2 = makeFixtureOrg('22222222-2222-4222-8222-222222222222', 'Comilla Sweets');
    const camp1 = makeFixtureCampaign(
      '33333333-3333-4333-8333-333333333333',
      org1.id,
      'Curd Gift Pack',
      'brief',
      'brief',
      1,
      '2026-12-12T10:00:00.000Z',
    );
    const camp2 = makeFixtureCampaign(
      '44444444-4444-4444-8444-444444444444',
      org2.id,
      'Roshmalai Fest',
      'plan',
      'budget',
      1,
      '2026-12-11T10:00:00.000Z',
    );

    await prepareDemo(page, 'tanvir');
    await page.route('**/api/v1/organisations?*', (route) =>
      route.fulfill({
        json: { items: [org1, org2], pagination: { page: 1, limit: 100, total: 2, totalPages: 1 } },
      }),
    );
    await page.route(`**/api/v1/organisations/${org1.id}/campaigns?*`, (route) =>
      route.fulfill({
        json: { items: [camp1], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      }),
    );
    await page.route(`**/api/v1/organisations/${org2.id}/campaigns?*`, (route) =>
      route.fulfill({
        json: { items: [camp2], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      }),
    );

    await page.goto('/admin/campaign');
    await expect(page.getByRole('link', { name: 'Curd Gift Pack', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Roshmalai Fest', exact: true })).toBeVisible();

    // Filter by client
    await page.getByRole('combobox', { name: 'Filter by client' }).click();
    await page.getByRole('option', { name: 'Bogra Dairy' }).click();
    await expect(page.getByRole('link', { name: 'Curd Gift Pack', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Roshmalai Fest', exact: true })).toHaveCount(0);

    // Combine with stage filter -> empty result
    await page.getByRole('combobox', { name: 'Filter by stage' }).click();
    await page.getByRole('option', { name: 'Budget' }).click();
    await expect(page.getByText('No campaigns match your filters.')).toBeVisible();

    // Clear filters restores both
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByRole('link', { name: 'Curd Gift Pack', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Roshmalai Fest', exact: true })).toBeVisible();
  });

  test('many campaigns across multiple pages all render', async ({ page }) => {
    const org = makeFixtureOrg('11111111-1111-4111-8111-111111111111', 'Dhaka Apparel');
    const page1Campaigns = Array.from({ length: 20 }, (_, i) =>
      makeFixtureCampaign(
        `33333333-3333-4333-8333-${String(i + 1).padStart(12, '0')}`,
        org.id,
        `Apparel Drop ${i + 1}`,
        'brief',
        'brief',
        i + 1,
      ),
    );
    const page2Campaigns = Array.from({ length: 5 }, (_, i) =>
      makeFixtureCampaign(
        `33333333-3333-4333-8333-${String(i + 21).padStart(12, '0')}`,
        org.id,
        `Apparel Drop ${i + 21}`,
        'live',
        'live',
        i + 21,
      ),
    );

    await prepareDemo(page, 'tanvir');
    await page.route('**/api/v1/organisations?*', (route) =>
      route.fulfill({
        json: { items: [org], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      }),
    );
    await page.route(`**/api/v1/organisations/${org.id}/campaigns?*`, (route) => {
      const url = new URL(route.request().url());
      const reqPage = Number(url.searchParams.get('page') ?? '1');
      return route.fulfill({
        json: {
          items: reqPage === 1 ? page1Campaigns : page2Campaigns,
          pagination: { page: reqPage, limit: 100, total: 25, totalPages: 2 },
        },
      });
    });

    await page.goto('/admin/campaign');
    await expect(page.getByText('1 Client · 25 Campaigns')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Apparel Drop 1', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Apparel Drop 25', exact: true })).toBeVisible();
  });

  test('empty state when no campaigns exist', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.route('**/api/v1/organisations?*', (route) =>
      route.fulfill({
        json: { items: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } },
      }),
    );

    await page.goto('/admin/campaign');
    await expect(page.getByText('No campaigns yet', { exact: true })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Kanchan Bake House');
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on list and workspace in ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const org = makeFixtureOrg('11111111-1111-4111-8111-111111111111', 'Sylhet Crafts');
      const campaign = makeFixtureCampaign(
        '22222222-2222-4222-8222-222222222222',
        org.id,
        'Eid Craft Sale',
        'brief',
        'brief',
      );

      await prepareDemo(page, 'tanvir');
      await page.route('**/api/v1/organisations?*', (route) =>
        route.fulfill({
          json: { items: [org], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
        }),
      );
      await page.route(`**/api/v1/organisations/${org.id}/campaigns?*`, (route) =>
        route.fulfill({
          json: { items: [campaign], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
        }),
      );
      await page.route(`**/api/v1/organisations/${org.id}`, (route) =>
        route.fulfill({ json: { organisation: org } }),
      );
      await page.route(`**/api/v1/organisations/${org.id}/campaigns/${campaign.id}`, (route) =>
        route.fulfill({ json: { campaign } }),
      );

      await page.goto('/admin/campaign');
      await expect(page.getByRole('link', { name: 'Eid Craft Sale', exact: true })).toBeVisible();
      await expectNoAxeViolations(page);

      await page.getByRole('link', { name: 'Eid Craft Sale', exact: true }).click();
      await expect(pageHeading(page, 'Eid Craft Sale')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test('at 375px mobile list and workspace have no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const org = makeFixtureOrg('11111111-1111-4111-8111-111111111111', 'Sylhet Crafts');
    const campaign = makeFixtureCampaign(
      '22222222-2222-4222-8222-222222222222',
      org.id,
      'Eid Craft Sale',
      'brief',
      'brief',
    );

    await prepareDemo(page, 'tanvir');
    await page.route('**/api/v1/organisations?*', (route) =>
      route.fulfill({
        json: { items: [org], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      }),
    );
    await page.route(`**/api/v1/organisations/${org.id}/campaigns?*`, (route) =>
      route.fulfill({
        json: { items: [campaign], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      }),
    );
    await page.route(`**/api/v1/organisations/${org.id}`, (route) =>
      route.fulfill({ json: { organisation: org } }),
    );
    await page.route(`**/api/v1/organisations/${org.id}/campaigns/${campaign.id}`, (route) =>
      route.fulfill({ json: { campaign } }),
    );

    await page.goto('/admin/campaign');
    await expect(page.getByRole('link', { name: 'Eid Craft Sale', exact: true })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole('link', { name: 'Eid Craft Sale', exact: true }).click();
    await expect(pageHeading(page, 'Eid Craft Sale')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('error cases', () => {
  test('a campaign id that does not exist shows Page not found', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/campaign?campaign=not-a-uuid');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();

    await page.goto(
      '/admin/campaign?organisation=11111111-1111-4111-8111-111111111111&campaign=00000000-0000-4000-8000-000000000000',
    );
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
  });

  test('API error shows the error state with retry on both list and workspace', async ({
    page,
  }) => {
    const org = makeFixtureOrg('11111111-1111-4111-8111-111111111111', 'Retry Client');
    const campaign = makeFixtureCampaign(
      '22222222-2222-4222-8222-222222222222',
      org.id,
      'Retry Campaign',
      'brief',
      'brief',
    );

    await prepareDemo(page, 'tanvir');

    let listAttempts = 0;
    await page.route('**/api/v1/organisations?*', (route) => {
      listAttempts += 1;
      if (listAttempts === 1) {
        return route.fulfill({ status: 500, json: { error: { code: 'internal' } } });
      }
      return route.fulfill({
        json: { items: [org], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      });
    });
    await page.route(`**/api/v1/organisations/${org.id}/campaigns?*`, (route) =>
      route.fulfill({
        json: { items: [campaign], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      }),
    );

    await page.goto('/admin/campaign');
    await expect(page.getByText("We couldn't load the campaign workspace.")).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: 'Retry Campaign', exact: true })).toBeVisible();

    let workspaceAttempts = 0;
    await page.route(`**/api/v1/organisations/${org.id}`, (route) =>
      route.fulfill({ json: { organisation: org } }),
    );
    await page.route(`**/api/v1/organisations/${org.id}/campaigns/${campaign.id}`, (route) => {
      workspaceAttempts += 1;
      if (workspaceAttempts === 1) {
        return route.fulfill({ status: 500, json: { error: { code: 'internal' } } });
      }
      return route.fulfill({ json: { campaign } });
    });

    await page.goto(`/admin/campaign?organisation=${org.id}&campaign=${campaign.id}`);
    await expect(page.getByText("We couldn't load the campaign workspace.")).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(pageHeading(page, 'Retry Campaign')).toBeVisible();
  });
});
