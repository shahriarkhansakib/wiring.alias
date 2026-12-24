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

async function seedClientWithCampaign(
  browser: Browser,
  names: { orgName: string; campaignName: string },
): Promise<{
  orgId: string;
  orgName: string;
  campaignId: string;
  campaignName: string;
  clientEmail: string;
}> {
  const suffix = uniqueSuffix();
  const clientEmail = `planner-owner-${suffix}@e2e.alias.local`;
  const clientContext = await browser.newContext();
  try {
    const signUp = await clientContext.request.post('/api/auth/sign-up/email', {
      headers: ORIGIN_HEADER,
      data: { name: `Owner ${suffix}`, email: clientEmail, password: E2E_PASSWORD },
    });
    expect(signUp.ok()).toBe(true);

    const orgRes = await clientContext.request.post('/api/v1/organisations', {
      headers: ORIGIN_HEADER,
      data: { name: names.orgName },
    });
    expect(orgRes.status()).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: Organisation };

    const campRes = await clientContext.request.post(
      `/api/v1/organisations/${organisation.id}/campaigns`,
      {
        headers: ORIGIN_HEADER,
        data: { name: names.campaignName },
      },
    );
    expect(campRes.status()).toBe(201);
    const { campaign } = (await campRes.json()) as { campaign: CampaignDto };

    return {
      orgId: organisation.id,
      orgName: organisation.name,
      campaignId: campaign.id,
      campaignName: campaign.name,
      clientEmail,
    };
  } finally {
    await clientContext.close();
  }
}

async function approveBriefViaApi(
  browser: Browser,
  page: Page,
  seeded: { orgId: string; campaignId: string; clientEmail: string },
): Promise<BriefDto> {
  const factPatch = await page.request.patch(`/api/v1/organisations/${seeded.orgId}/client-facts`, {
    headers: ORIGIN_HEADER,
    data: {
      primaryOffer: 'Seasonal apparel collection',
      primaryObjective: 'Increase online inquiries',
      location: 'Dhaka, Sylhet',
      totalBudget: 3_000_000,
      targetDuration: '14 days',
    },
  });
  expect(factPatch.ok()).toBe(true);

  const genRes = await page.request.post(`/api/v1/organisations/${seeded.orgId}/briefs`, {
    headers: ORIGIN_HEADER,
    data: { campaignId: seeded.campaignId },
  });
  expect(genRes.status()).toBe(201);
  const { brief } = (await genRes.json()) as { brief: BriefDto };

  const staffSendRes = await page.request.post(
    `/api/v1/organisations/${seeded.orgId}/briefs/${brief.id}/approve`,
    { headers: ORIGIN_HEADER, data: {} },
  );
  expect(staffSendRes.status()).toBe(200);

  const clientContext = await browser.newContext();
  try {
    const signIn = await clientContext.request.post('/api/auth/sign-in/email', {
      headers: ORIGIN_HEADER,
      data: { email: seeded.clientEmail, password: E2E_PASSWORD },
    });
    expect(signIn.ok()).toBe(true);
    const clientApprove = await clientContext.request.post(
      `/api/v1/organisations/${seeded.orgId}/briefs/${brief.id}/approve`,
      { headers: ORIGIN_HEADER, data: {} },
    );
    expect(clientApprove.status()).toBe(200);
    return ((await clientApprove.json()) as { brief: BriefDto }).brief;
  } finally {
    await clientContext.close();
  }
}

test.describe('happy paths', () => {
  test('/admin/planner shows real queued campaign in plan stage linking to Budget step, and empty queue state', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `Planner Org ${tag}`,
      campaignName: `Planner Campaign ${tag}`,
    });
    await signInViaApi(page, 'tanvir');
    await approveBriefViaApi(browser, page, seeded);

    await page.goto('/admin/planner');
    await expect(pageHeading(page, 'Budget planner')).toHaveText('Budget planner');
    const queueNav = page.getByRole('navigation', { name: 'Campaigns in budget planning' });
    const rowLink = queueNav.getByRole('link').filter({ hasText: seeded.orgName });
    await expect(rowLink).toBeVisible();
    await expect(rowLink).toHaveAttribute(
      'href',
      `/admin/campaign?organisation=${seeded.orgId}&campaign=${seeded.campaignId}&step=budget`,
    );
    await expect(rowLink.getByText(`Campaign 1: ${seeded.campaignName} · Needs a plan`)).toHaveText(
      `Campaign 1: ${seeded.campaignName} · Needs a plan`,
    );
    await expect(rowLink.getByText('Open budget step')).toHaveText('Open budget step');

    await rowLink.click();
    await expect(page).toHaveURL(
      `/admin/campaign?organisation=${seeded.orgId}&campaign=${seeded.campaignId}&step=budget`,
    );

    // Deterministic empty queue check (independent of parallel CI specs in Postgres).
    await page.route('**/api/v1/planner-queue*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
      });
    });
    await page.goto('/admin/planner');
    await expect(page.getByText('No campaigns waiting')).toHaveText('No campaigns waiting');
  });
});

test.describe('edge cases and accessibility', () => {
  test('/admin/planner renders oldest-first queue ordering and switches pages via Previous/Next', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const older = await seedClientWithCampaign(browser, {
      orgName: `Older Planner ${tag}`,
      campaignName: `Older Run ${tag}`,
    });
    const newer = await seedClientWithCampaign(browser, {
      orgName: `Newer Planner ${tag}`,
      campaignName: `Newer Run ${tag}`,
    });
    await signInViaApi(page, 'tanvir');
    await approveBriefViaApi(browser, page, older);
    await approveBriefViaApi(browser, page, newer);

    // Real API returns older startedAt before newer startedAt.
    await page.goto('/admin/planner');
    const queueNav = page.getByRole('navigation', { name: 'Campaigns in budget planning' });
    await expect(queueNav.getByRole('link').filter({ hasText: older.orgName })).toBeVisible();
    await expect(queueNav.getByRole('link').filter({ hasText: newer.orgName })).toBeVisible();
    const texts = await queueNav.getByRole('link').allTextContents();
    const olderIdx = texts.findIndex((text) => text.includes(older.orgName));
    const newerIdx = texts.findIndex((text) => text.includes(newer.orgName));
    expect(olderIdx).toBeGreaterThanOrEqual(0);
    expect(newerIdx).toBeGreaterThan(olderIdx);

    // Pagination controls step cleanly between pages 1 and 2.
    const makeItem = (idSuffix: string, orgName: string) => ({
      organisation: { id: `11111111-1111-4111-8111-${idSuffix}`, name: orgName },
      campaign: {
        id: `22222222-2222-4222-8222-${idSuffix}`,
        number: 1,
        name: 'Autumn Launch',
        stage: 'plan',
        startedAt: '2026-12-01T10:00:00.000Z',
      },
      brief: {
        id: `33333333-3333-4333-8333-${idSuffix}`,
        version: 1,
        durationDays: 14,
        budget: 2_000_000,
      },
      plan: null,
    });

    await page.route('**/api/v1/planner-queue*', async (route) => {
      const url = new URL(route.request().url());
      const reqPage = Number(url.searchParams.get('page') ?? '1');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          reqPage === 1
            ? {
                items: [makeItem('000000000001', 'First Queue Co')],
                pagination: { page: 1, limit: 20, total: 21, totalPages: 2 },
              }
            : {
                items: [makeItem('000000000002', 'Second Queue Co')],
                pagination: { page: 2, limit: 20, total: 21, totalPages: 2 },
              },
        ),
      });
    });

    await page.goto('/admin/planner');
    await expect(page.getByText('Page 1 of 2')).toHaveText('Page 1 of 2');
    await expect(page.getByText('First Queue Co')).toHaveText('First Queue Co');
    await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page.getByText('Page 2 of 2')).toHaveText('Page 2 of 2');
    await expect(page.getByText('Second Queue Co')).toHaveText('Second Queue Co');
    await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByText('Page 1 of 2')).toHaveText('Page 1 of 2');
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe WCAG 2.2 AA and 375px layout pass on /admin/planner in ${theme} theme`, async ({
      page,
      browser,
    }) => {
      const tag = uniqueSuffix();
      const seeded = await seedClientWithCampaign(browser, {
        orgName: `Axe Planner ${tag}`,
        campaignName: `Axe Campaign ${tag}`,
      });
      await signInViaApi(page, 'tanvir');
      await approveBriefViaApi(browser, page, seeded);

      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto('/admin/planner');

      await expect(pageHeading(page, 'Budget planner')).toHaveText('Budget planner');
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
    });
  }
});
