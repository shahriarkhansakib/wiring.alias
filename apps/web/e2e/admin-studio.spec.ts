import { expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD, expectNoAxeViolations, pageHeading, signInViaApi } from './support';

// Creative studio (`/admin/studio`, Issue #186): read-only paginated cross-client overview backed
// by `GET /api/v1/creative-queue`.

const ORIGIN = { origin: 'http://localhost:3100' };

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function createCampaignAtCreativesStaffReview(
  page: Page,
  orgName: string,
  campaignName: string,
): Promise<{ orgId: string; campaignId: string }> {
  const suffix = uniqueSuffix();
  await page.context().clearCookies();
  const signUp = await page.request.post('/api/auth/sign-up/email', {
    headers: ORIGIN,
    data: {
      name: `Owner ${suffix}`,
      email: `studio-${suffix}@e2e.alias.local`,
      password: E2E_PASSWORD,
    },
  });
  expect(signUp.ok()).toBe(true);

  const orgRes = await page.request.post('/api/v1/organisations', {
    headers: ORIGIN,
    data: { name: orgName },
  });
  expect(orgRes.status()).toBe(201);
  const { organisation } = (await orgRes.json()) as { organisation: { id: string } };

  const campRes = await page.request.post(`/api/v1/organisations/${organisation.id}/campaigns`, {
    headers: ORIGIN,
    data: { name: campaignName },
  });
  expect(campRes.status()).toBe(201);
  const { campaign } = (await campRes.json()) as { campaign: { id: string } };

  // Staff generates brief and sends to client; client approves brief -> stage=plan.
  await signInViaApi(page, 'tanvir');
  await page.request.patch(`/api/v1/organisations/${organisation.id}/client-facts`, {
    headers: ORIGIN,
    data: {
      primaryOffer: 'Eid cake collection',
      primaryObjective: 'Drive Messenger orders',
      location: 'Dhanmondi, Banani',
      totalBudget: 3_000_000,
      targetDuration: '14 days',
    },
  });
  const briefGen = await page.request.post(`/api/v1/organisations/${organisation.id}/briefs`, {
    headers: ORIGIN,
    data: { campaignId: campaign.id },
  });
  expect(briefGen.status()).toBe(201);
  const { brief } = (await briefGen.json()) as { brief: { id: string } };

  expect(
    (
      await page.request.post(
        `/api/v1/organisations/${organisation.id}/briefs/${brief.id}/approve`,
        {
          headers: ORIGIN,
          data: {},
        },
      )
    ).status(),
  ).toBe(200);

  await page.context().clearCookies();
  await page.request.post('/api/auth/sign-in/email', {
    headers: ORIGIN,
    data: { email: `studio-${suffix}@e2e.alias.local`, password: E2E_PASSWORD },
  });
  expect(
    (
      await page.request.post(
        `/api/v1/organisations/${organisation.id}/briefs/${brief.id}/approve`,
        {
          headers: ORIGIN,
          data: {},
        },
      )
    ).status(),
  ).toBe(200);

  // Staff generates plan and sends to client; client approves plan -> stage=creatives.
  await signInViaApi(page, 'tanvir');
  const planGen = await page.request.post(`/api/v1/organisations/${organisation.id}/plans`, {
    headers: ORIGIN,
    data: { campaignId: campaign.id },
  });
  expect(planGen.status()).toBe(201);
  const { plan } = (await planGen.json()) as { plan: { id: string } };

  expect(
    (
      await page.request.post(`/api/v1/organisations/${organisation.id}/plans/${plan.id}/approve`, {
        headers: ORIGIN,
        data: {},
      })
    ).status(),
  ).toBe(200);

  await page.context().clearCookies();
  await page.request.post('/api/auth/sign-in/email', {
    headers: ORIGIN,
    data: { email: `studio-${suffix}@e2e.alias.local`, password: E2E_PASSWORD },
  });
  expect(
    (
      await page.request.post(`/api/v1/organisations/${organisation.id}/plans/${plan.id}/approve`, {
        headers: ORIGIN,
        data: {},
      })
    ).status(),
  ).toBe(200);

  // Staff generates creative set v1 -> status=staff_review.
  await signInViaApi(page, 'tanvir');
  const setGen = await page.request.post(
    `/api/v1/organisations/${organisation.id}/campaigns/${campaign.id}/creative-sets/generate`,
    { headers: ORIGIN, data: {} },
  );
  expect(setGen.status()).toBe(201);

  return { orgId: organisation.id, campaignId: campaign.id };
}

test.describe('happy paths', () => {
  test('a creative set in staff review appears in Studio and on the dashboard, and its link opens the Creatives step', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const orgName = `Studio Bakery ${suffix}`;
    const campaignName = `Eid Creatives ${suffix}`;
    const { orgId, campaignId } = await createCampaignAtCreativesStaffReview(
      page,
      orgName,
      campaignName,
    );

    await page.goto('/admin/studio');
    await expect(pageHeading(page, 'Creative studio')).toBeVisible();
    const studioLink = page.getByRole('link', { name: new RegExp(orgName) });
    await expect(studioLink).toBeVisible();
    await expect(studioLink).toContainText(campaignName);
    await expect(studioLink).toContainText('Staff review');

    await studioLink.click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/campaign\\?organisation=${orgId}&campaign=${campaignId}&step=creatives`),
    );

    // Also appears on Dashboard under Creatives and links straight to the Creatives step.
    await page.goto('/admin');
    const creativesSection = page.getByRole('region', { name: 'Creatives to generate or review' });
    const dashLink = creativesSection.getByRole('link', { name: new RegExp(orgName) });
    await expect(dashLink).toBeVisible();
    await expect(dashLink).toContainText(campaignName);
    await dashLink.click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/campaign\\?organisation=${orgId}&campaign=${campaignId}&step=creatives`),
    );
  });
});

test.describe('edge cases', () => {
  test('empty queue shows the empty state', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    await page.route('**/api/v1/creative-queue?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
      });
    });

    await page.goto('/admin/studio');
    await expect(page.getByText('No campaigns waiting for creatives')).toBeVisible();
  });

  test('two clients with the same campaign name are told apart, and pagination works across pages', async ({
    page,
  }) => {
    await signInViaApi(page, 'tanvir');
    const now = new Date().toISOString();

    await page.route('**/api/v1/creative-queue?*', async (route) => {
      const url = new URL(route.request().url());
      const reqPage = Number(url.searchParams.get('page') ?? '1');
      if (reqPage === 1) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                organisation: { id: '11111111-1111-4111-8111-111111111111', name: 'Alpha Bakery' },
                campaign: {
                  id: '21111111-1111-4111-8111-111111111111',
                  number: 1,
                  name: 'Eid Launch',
                  stage: 'creatives',
                  startedAt: now,
                },
                creativeSet: {
                  id: '31111111-1111-4111-8111-111111111111',
                  version: 1,
                  status: 'staff_review',
                  creativeCount: 4,
                  updatedAt: now,
                },
              },
              {
                organisation: { id: '12222222-2222-4222-8222-222222222222', name: 'Beta Crafts' },
                campaign: {
                  id: '22222222-2222-4222-8222-222222222222',
                  number: 1,
                  name: 'Eid Launch',
                  stage: 'creatives',
                  startedAt: now,
                },
                creativeSet: null,
              },
            ],
            pagination: { page: 1, limit: 20, total: 21, totalPages: 2 },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              organisation: { id: '13333333-3333-4333-8333-333333333333', name: 'Gamma Foods' },
              campaign: {
                id: '23333333-3333-4333-8333-333333333333',
                number: 1,
                name: 'Page Two Launch',
                stage: 'creatives',
                startedAt: now,
              },
              creativeSet: null,
            },
          ],
          pagination: { page: 2, limit: 20, total: 21, totalPages: 2 },
        }),
      });
    });

    await page.goto('/admin/studio');
    await expect(page.getByRole('link', { name: /Alpha Bakery.*Eid Launch/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Beta Crafts.*Eid Launch/ })).toBeVisible();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();

    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('link', { name: /Gamma Foods.*Page Two Launch/ })).toBeVisible();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await signInViaApi(page, 'tanvir');
      await page.goto('/admin/studio');
      await expect(pageHeading(page, 'Creative studio')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('a client gets 403 from GET /api/v1/creative-queue', async ({ page }) => {
    await signInViaApi(page, 'farzana');
    const res = await page.request.get('/api/v1/creative-queue?page=1&limit=20');
    expect(res.status()).toBe(403);
  });

  test('API failure shows error state with working retry', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    let fail = true;
    await page.route('**/api/v1/creative-queue?*', async (route) => {
      if (fail) {
        fail = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin/studio');
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  });
});
