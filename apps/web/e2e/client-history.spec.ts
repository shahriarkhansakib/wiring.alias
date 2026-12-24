import type { BriefDto, CampaignDto, Organisation } from '@alias/contracts';
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
} from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpFreshClient(
  page: Page,
  prefix: string,
  suffix = uniqueSuffix(),
): Promise<{ email: string }> {
  const email = `${prefix}-${suffix}@e2e.alias.local`;
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: ORIGIN_HEADER,
    data: { name: `${prefix} ${suffix}`, email, password: E2E_PASSWORD },
  });
  expect(res.ok(), `sign-up failed with ${res.status()}`).toBe(true);
  return { email };
}

async function createOrgViaApi(page: Page, name: string): Promise<Organisation> {
  const res = await page.request.post('/api/v1/organisations', {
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
  const res = await page.request.post(`/api/v1/organisations/${organisationId}/campaigns`, {
    headers: ORIGIN_HEADER,
    data: { name },
  });
  expect(res.status()).toBe(201);
  const { campaign } = (await res.json()) as { campaign: CampaignDto };
  return campaign;
}

async function seedStaffGeneratedBrief(
  browser: Browser,
  organisationId: string,
  campaignId: string,
  sendToClient: boolean,
): Promise<BriefDto> {
  const staffContext = await browser.newContext();
  try {
    const staffPage = await staffContext.newPage();
    await signInViaApi(staffPage, 'nusrat');
    await staffPage.request.patch(`/api/v1/organisations/${organisationId}/client-facts`, {
      headers: ORIGIN_HEADER,
      data: {
        primaryOffer: 'Spice gift hampers',
        primaryObjective: 'Increase online orders',
        location: 'Dhanmondi, Uttara',
        totalBudget: 3_000_000,
        targetDuration: '14 days',
      },
    });
    const genRes = await staffPage.request.post(`/api/v1/organisations/${organisationId}/briefs`, {
      headers: ORIGIN_HEADER,
      data: { campaignId },
    });
    expect(genRes.status()).toBe(201);
    const { brief } = (await genRes.json()) as { brief: BriefDto };

    if (sendToClient) {
      const approveRes = await staffPage.request.post(
        `/api/v1/organisations/${organisationId}/briefs/${brief.id}/approve`,
        {
          headers: ORIGIN_HEADER,
          data: {},
        },
      );
      expect(approveRes.status()).toBe(200);
      const payload = (await approveRes.json()) as { brief: BriefDto };
      return payload.brief;
    }

    return brief;
  } finally {
    await staffContext.close();
  }
}

test.describe('happy paths', () => {
  test('fresh organisation shows empty states, supports fact CRUD across reloads, and shows real campaign brief history with Q1 visibility', async ({
    page,
    browser,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, 'history-owner', suffix);
    const org = await createOrgViaApi(page, `Dhaka Spices ${suffix}`);

    await page.goto('/app/history');
    await expect(pageHeading(page, 'Knowledge and history')).toBeVisible();

    const factsRegion = page.getByRole('region', { name: 'What Alias knows about your business' });
    const runsRegion = page.getByRole('region', { name: 'Your runs' });

    // Fresh org shows empty states for both Knowledge and Campaign history.
    await expect(factsRegion.getByText('Nothing learned yet')).toBeVisible();
    await expect(runsRegion.getByText('No campaigns yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start a new chat' })).toHaveAttribute(
      'href',
      '/app/chat',
    );

    const addButton = factsRegion.getByRole('button', { name: 'Add fact' });
    const addInput = factsRegion.getByRole('textbox', { name: 'Add a business fact' });
    await expect(addButton).toBeDisabled();
    await addInput.fill('   ');
    await expect(addButton).toBeDisabled();

    // Add a fact and verify PostgreSQL persistence across reload.
    await addInput.fill('Open 10 am to 10 pm daily in Dhanmondi.');
    await expect(addButton).toBeEnabled();
    await addButton.click();
    await expect(page.getByText('Fact added.')).toBeVisible();
    await expect(factsRegion.getByText('Open 10 am to 10 pm daily in Dhanmondi.')).toBeVisible();
    await expect(factsRegion.getByText('From your chat')).toBeVisible();

    await page.reload();
    await expect(factsRegion.getByText('Open 10 am to 10 pm daily in Dhanmondi.')).toBeVisible();

    // Edit the fact and confirm persistence across reload.
    await factsRegion.getByRole('button', { name: 'Edit fact' }).click();
    const editInput = factsRegion.getByRole('textbox', { name: 'Edit business fact' });
    await editInput.fill('Open 9 am to 11 pm with same-day delivery.');
    await factsRegion.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Fact updated.')).toBeVisible();
    await expect(factsRegion.getByText('Open 9 am to 11 pm with same-day delivery.')).toBeVisible();

    await page.reload();
    await expect(factsRegion.getByText('Open 9 am to 11 pm with same-day delivery.')).toBeVisible();

    // Create a campaign; staff generates v1 (staff_review hidden by Q1), then sends to client.
    const campaign = await createCampaignViaApi(page, org.id, `Eid Spice Campaign ${suffix}`);
    const draftBrief = await seedStaffGeneratedBrief(browser, org.id, campaign.id, false);

    await page.reload();
    await expect(runsRegion.getByRole('heading', { name: 'Run 1' })).toBeVisible();
    await expect(runsRegion.getByRole('link', { name: campaign.name })).toHaveAttribute(
      'href',
      `/app/campaigns/${campaign.id}?org=${org.id}`,
    );
    await runsRegion.getByRole('button', { name: 'Details' }).click();
    await expect(runsRegion.getByText('Not ready yet').first()).toBeVisible();

    // Once staff sends brief to client, Offer and Budget appear on /app/history.
    const staffContext = await browser.newContext();
    try {
      const staffPage = await staffContext.newPage();
      await signInViaApi(staffPage, 'nusrat');
      const sendRes = await staffPage.request.post(
        `/api/v1/organisations/${org.id}/briefs/${draftBrief.id}/approve`,
        { headers: ORIGIN_HEADER, data: {} },
      );
      expect(sendRes.status()).toBe(200);
    } finally {
      await staffContext.close();
    }

    await page.reload();
    await runsRegion.getByRole('button', { name: 'Details' }).click();
    await expect(runsRegion.getByText(draftBrief.offer)).toBeVisible();
    await expect(runsRegion.getByText('৳30,000.00')).toBeVisible();

    // Delete the fact and confirm it stays gone after reload.
    await factsRegion.getByRole('button', { name: 'Delete fact' }).click();
    await expect(page.getByText('Fact removed.')).toBeVisible();
    await expect(factsRegion.getByText('Nothing learned yet')).toBeVisible();

    await page.reload();
    await expect(factsRegion.getByText('Nothing learned yet')).toBeVisible();
  });
});

test.describe('edge cases and accessibility', () => {
  test('at 375px /app/history renders without horizontal scroll and recovers from load error', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, 'history-mobile', suffix);
    const org = await createOrgViaApi(page, `Mobile History ${suffix}`);

    let failOnce = true;
    await page.route(`**/api/v1/organisations/${org.id}/knowledge-facts*`, async (route) => {
      if (failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Temporary failure' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app/history');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();

    await expect(page.getByText('Nothing learned yet')).toBeVisible();
    await expect(page.getByText('No campaigns yet')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe WCAG 2.2 AA and 375px layout pass on /app/history in ${theme} theme`, async ({
      page,
      browser,
    }) => {
      const suffix = uniqueSuffix();
      await signUpFreshClient(page, `history-axe-${theme}`, suffix);
      const org = await createOrgViaApi(page, `Axe History ${suffix}`);
      const campaign = await createCampaignViaApi(page, org.id, `Axe Campaign ${suffix}`);
      await seedStaffGeneratedBrief(browser, org.id, campaign.id, true);

      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto('/app/history');

      await page.getByLabel('Add a business fact').fill('Verified halal kitchen in Banani.');
      await page.getByRole('button', { name: 'Add fact' }).click();
      await expect(page.getByText('Verified halal kitchen in Banani.')).toBeVisible();
      await expect(page.getByRole('link', { name: campaign.name })).toBeVisible();
      // Wait for the Sonner toast to dismiss so axe never measures mid-fade contrast.
      await expect(page.getByText('Fact added.')).toHaveCount(0, { timeout: 10_000 });

      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('one client cannot see or read another organisation’s facts (404 API and Page not found / empty UI)', async ({
    page,
    browser,
  }) => {
    const suffix = uniqueSuffix();
    const secretStatement = `Confidential margin target ${suffix}`;

    // Client A creates Org A and adds a KnowledgeFact.
    const clientAContext = await browser.newContext();
    let orgAId = '';
    try {
      const pageA = await clientAContext.newPage();
      await signUpFreshClient(pageA, 'history-tenant-a', suffix);
      const orgA = await createOrgViaApi(pageA, `Tenant A ${suffix}`);
      orgAId = orgA.id;
      const factRes = await pageA.request.post(`/api/v1/organisations/${orgA.id}/knowledge-facts`, {
        headers: ORIGIN_HEADER,
        data: { statement: secretStatement, source: 'chat' },
      });
      expect(factRes.status()).toBe(201);
    } finally {
      await clientAContext.close();
    }

    // Client B signs up and creates Org B; cannot read Org A's facts via API or URL.
    await signUpFreshClient(page, 'history-tenant-b', suffix);
    await createOrgViaApi(page, `Tenant B ${suffix}`);

    const apiRead = await page.request.get(`/api/v1/organisations/${orgAId}/knowledge-facts`);
    expect(apiRead.status()).toBe(404);

    await page.goto(`/app/history?org=${orgAId}`);
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
    await expect(page.getByText(secretStatement)).toHaveCount(0);

    await page.goto('/app/history');
    await expect(page.getByText('Nothing learned yet')).toBeVisible();
    await expect(page.getByText(secretStatement)).toHaveCount(0);
  });
});
