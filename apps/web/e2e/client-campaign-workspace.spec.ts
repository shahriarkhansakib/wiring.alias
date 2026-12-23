import type { CampaignDto, Organisation } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD, expectNoAxeViolations, horizontalOverflow, pageHeading } from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpClient(page: Page, suffix = uniqueSuffix()): Promise<{ email: string }> {
  const email = `client-${suffix}@e2e.alias.local`;
  const res = await page.request.post('http://localhost:3100/api/auth/sign-up/email', {
    headers: ORIGIN_HEADER,
    data: {
      name: `Client ${suffix}`,
      email,
      password: E2E_PASSWORD,
    },
  });
  expect(res.ok()).toBe(true);
  return { email };
}

async function createOrgViaApi(page: Page, name: string): Promise<Organisation> {
  const res = await page.request.post('http://localhost:3100/api/v1/organisations', {
    headers: ORIGIN_HEADER,
    data: { name },
  });
  expect(res.status()).toBe(201);
  const { organisation } = (await res.json()) as { organisation: Organisation };
  return organisation;
}

async function createCampaignViaApi(
  page: Page,
  organisationId: string,
  name: string,
): Promise<CampaignDto> {
  const res = await page.request.post(
    `http://localhost:3100/api/v1/organisations/${organisationId}/campaigns`,
    {
      headers: ORIGIN_HEADER,
      data: { name },
    },
  );
  expect(res.status()).toBe(201);
  const { campaign } = (await res.json()) as { campaign: CampaignDto };
  return campaign;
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
): CampaignDto {
  return {
    id,
    organisationId,
    number,
    name,
    stage,
    step,
    startedAt: '2026-12-10T10:00:00.000Z',
    createdByUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  };
}

test.describe('happy paths', () => {
  test('full journey: sign up, create workspace, create campaign, open each of the four steps with empty states only', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);

    await page.goto('/app/campaigns');
    await expect(pageHeading(page, 'Campaigns')).toBeVisible();
    await expect(page.getByText('Create your first workspace')).toBeVisible();

    // Create workspace via UI dialog
    await page.getByRole('button', { name: 'Create workspace' }).click();
    const orgDialog = page.getByRole('dialog');
    await orgDialog.getByLabel('Workspace name').fill(`Dhaka Bakery ${suffix}`);
    await orgDialog.getByRole('button', { name: 'Create workspace' }).click();
    await expect(page.getByText('No campaigns yet')).toBeVisible();

    // Create campaign via UI dialog
    await page.getByRole('button', { name: 'New campaign' }).first().click();
    const campDialog = page.getByRole('dialog');
    await campDialog.getByLabel('Campaign name').fill('Eid Cake Launch');
    await campDialog.getByRole('button', { name: 'Create campaign' }).click();

    // Opens /app/campaigns/[id] at step Brief
    await expect(page).toHaveURL(/\/app\/campaigns\/[0-9a-f-]{36}/);
    await expect(pageHeading(page, 'Eid Cake Launch')).toBeVisible();

    // Exactly four steps: Brief, Budget, Creatives, Live
    const stepButtons = page.locator('ol li button');
    await expect(stepButtons).toHaveCount(4);
    await expect(page.locator('[aria-current="step"]')).toContainText('Brief');

    // Step 1: Brief — empty/waiting state, zero demo content
    await expect(page.getByText('Waiting for Alias to prepare your brief')).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Kanchan Bake House');
    await expect(page.getByRole('main')).not.toContainText('৳30,000');

    // Step 2: Budget
    await page.getByRole('button', { name: /Budget/ }).click();
    await expect(page.getByText('No budget plan yet')).toBeVisible();

    // Step 3: Creatives
    await page.getByRole('button', { name: /Creatives/ }).click();
    await expect(page.getByText('No creatives yet')).toBeVisible();

    // Step 4: Live
    await page.getByRole('button', { name: /Live/ }).click();
    await expect(page.getByText('Campaign not live yet')).toBeVisible();

    // Back to list shows the created campaign at step Brief
    await page.getByRole('link', { name: 'Back to campaigns' }).click();
    await expect(page.getByRole('link', { name: 'Eid Cake Launch', exact: true })).toBeVisible();
  });

  test('switching workspaces switches the campaign list', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    const orgA = await createOrgViaApi(page, `Alpha Foods ${suffix}`);
    const orgB = await createOrgViaApi(page, `Beta Crafts ${suffix}`);
    await createCampaignViaApi(page, orgA.id, 'Alpha Summer Promo');
    await createCampaignViaApi(page, orgB.id, 'Beta Winter Drop');

    await page.goto(`/app/campaigns?org=${orgA.id}`);
    await expect(page.getByRole('link', { name: 'Alpha Summer Promo', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Beta Winter Drop', exact: true })).toHaveCount(0);

    await page.getByRole('combobox', { name: 'Workspace' }).click();
    await page.getByRole('option', { name: orgB.name }).click();

    await expect(page.getByRole('link', { name: 'Beta Winter Drop', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Alpha Summer Promo', exact: true })).toHaveCount(
      0,
    );
  });
});

test.describe('edge cases', () => {
  test('many campaigns and long names render cleanly with no horizontal overflow at 375px', async ({
    page,
  }) => {
    await signUpClient(page);
    const orgId = '11111111-1111-4111-8111-111111111111';
    const org = makeFixtureOrg(orgId, 'Long Name Atelier');
    const longName =
      'Ramadan and Eid-ul-Fitr Premium Handcrafted Dessert Gift Box Collection Across Dhaka Metropolitan Delivery Zones';
    const campaigns = Array.from({ length: 12 }, (_, i) =>
      makeFixtureCampaign(
        `33333333-3333-4333-8333-${String(i + 1).padStart(12, '0')}`,
        orgId,
        i === 0 ? longName : `Campaign Run ${i + 1}`,
        'brief',
        'brief',
        i + 1,
      ),
    );

    await page.route('**/api/v1/organisations?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [org],
          pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
        }),
      });
    });
    await page.route(`**/api/v1/organisations/${orgId}/campaigns?*`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: campaigns,
          pagination: { page: 1, limit: 100, total: campaigns.length, totalPages: 1 },
        }),
      });
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app/campaigns');
    await expect(page.getByText('12 Campaigns')).toBeVisible();
    await expect(page.getByRole('link', { name: longName, exact: true })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const { stage, step, label } of [
    { stage: 'brief', step: 'brief', label: 'Brief' },
    { stage: 'plan', step: 'budget', label: 'Budget' },
    { stage: 'creatives', step: 'creatives', label: 'Creatives' },
    { stage: 'live', step: 'live', label: 'Live' },
  ] as const) {
    test(`a campaign at stage "${stage}" highlights "${label}" as the current step`, async ({
      page,
    }) => {
      await signUpClient(page);
      const orgId = '11111111-1111-4111-8111-111111111111';
      const campId = '44444444-4444-4444-8444-444444444444';
      const org = makeFixtureOrg(orgId, 'Stage Test Studio');
      const campaign = makeFixtureCampaign(campId, orgId, `Campaign at ${stage}`, stage, step);

      await page.route(`**/api/v1/organisations/${orgId}`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ organisation: org }),
        });
      });
      await page.route(`**/api/v1/organisations/${orgId}/campaigns/${campId}`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ campaign }),
        });
      });

      await page.goto(`/app/campaigns/${campId}?org=${orgId}`);
      await expect(pageHeading(page, `Campaign at ${stage}`)).toBeVisible();
      await expect(page.locator('[aria-current="step"]')).toContainText(label);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on list and workspace in ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await signUpClient(page);
      const org = await createOrgViaApi(page, `Axe Bakery ${uniqueSuffix()}`);
      const campaign = await createCampaignViaApi(page, org.id, 'Accessible Launch');

      await page.goto(`/app/campaigns?org=${org.id}`);
      await expect(
        page.getByRole('link', { name: 'Accessible Launch', exact: true }),
      ).toBeVisible();
      await expectNoAxeViolations(page);

      await page.goto(`/app/campaigns/${campaign.id}?org=${org.id}`);
      await expect(pageHeading(page, 'Accessible Launch')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test("opening another organisation's campaign shows Page not found", async ({
    page,
    context,
  }) => {
    const otherPage = await context.newPage();
    try {
      await signUpClient(otherPage);
      const otherOrg = await createOrgViaApi(otherPage, `Other Org ${uniqueSuffix()}`);
      const otherCampaign = await createCampaignViaApi(otherPage, otherOrg.id, 'Secret Campaign');

      await signUpClient(page);
      await createOrgViaApi(page, `My Org ${uniqueSuffix()}`);
      await page.goto(`/app/campaigns/${otherCampaign.id}`);
      await expect(pageHeading(page, 'Page not found')).toBeVisible();
    } finally {
      await otherPage.close();
    }
  });

  test('API error on /app/campaigns shows error state with working retry', async ({ page }) => {
    await signUpClient(page);
    const org = await createOrgViaApi(page, `Retry Org ${uniqueSuffix()}`);

    let failOnce = true;
    await page.route(`**/api/v1/organisations/${org.id}/campaigns?*`, async (route) => {
      if (failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Temporary error' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`/app/campaigns?org=${org.id}`);
    await expect(page.getByText("We couldn't load your campaigns.")).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('No campaigns yet')).toBeVisible();
  });

  test('submitting a blank campaign name shows inline validation error', async ({ page }) => {
    await signUpClient(page);
    const org = await createOrgViaApi(page, `Validation Org ${uniqueSuffix()}`);

    await page.goto(`/app/campaigns?org=${org.id}`);
    await page.getByRole('button', { name: 'New campaign' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Campaign name').fill('   ');
    await dialog.getByRole('button', { name: 'Create campaign' }).click();
    await expect(dialog.getByText('Enter a campaign name before creating.')).toBeVisible();
  });
});
