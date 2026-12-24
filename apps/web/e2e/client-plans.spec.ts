import type { BriefDto, BudgetPlanDto, CampaignDto, Organisation } from '@alias/contracts';
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
} from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };
const UNICODE_COMMENT = 'সন্ধ্যার জন্য স্টোরিজে আরও বাজেট দিন 🎂';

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
  const clientEmail = `plan-client-${suffix}@e2e.alias.local`;
  const clientContext = await browser.newContext();
  try {
    const signUp = await clientContext.request.post('/api/auth/sign-up/email', {
      headers: ORIGIN_HEADER,
      data: { name: `Client ${suffix}`, email: clientEmail, password: E2E_PASSWORD },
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

async function signInClientViaApi(page: Page, email: string): Promise<void> {
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-in/email', {
    headers: ORIGIN_HEADER,
    data: { email, password: E2E_PASSWORD },
  });
  expect(res.ok()).toBe(true);
}

async function seedApprovedBriefAndPlan(
  browser: Browser,
  seeded: { orgId: string; campaignId: string; clientEmail: string },
  mode: 'staff_review' | 'client_review',
): Promise<BudgetPlanDto> {
  const staffContext = await browser.newContext();
  try {
    const staffPage = await staffContext.newPage();
    await signInViaApi(staffPage, 'tanvir');

    const factPatch = await staffPage.request.patch(
      `/api/v1/organisations/${seeded.orgId}/client-facts`,
      {
        headers: ORIGIN_HEADER,
        data: {
          primaryOffer: 'Eid special bakery boxes',
          primaryObjective: 'Drive Messenger inquiries',
          location: 'Uttara, Banani',
          totalBudget: 3_000_000,
          targetDuration: '14 days',
        },
      },
    );
    expect(factPatch.ok()).toBe(true);

    const genBrief = await staffPage.request.post(`/api/v1/organisations/${seeded.orgId}/briefs`, {
      headers: ORIGIN_HEADER,
      data: { campaignId: seeded.campaignId },
    });
    expect(genBrief.status()).toBe(201);
    const { brief } = (await genBrief.json()) as { brief: BriefDto };

    const staffSendBrief = await staffPage.request.post(
      `/api/v1/organisations/${seeded.orgId}/briefs/${brief.id}/approve`,
      { headers: ORIGIN_HEADER, data: {} },
    );
    expect(staffSendBrief.status()).toBe(200);

    const clientContext = await browser.newContext();
    try {
      const signIn = await clientContext.request.post('/api/auth/sign-in/email', {
        headers: ORIGIN_HEADER,
        data: { email: seeded.clientEmail, password: E2E_PASSWORD },
      });
      expect(signIn.ok()).toBe(true);
      const clientApproveBrief = await clientContext.request.post(
        `/api/v1/organisations/${seeded.orgId}/briefs/${brief.id}/approve`,
        { headers: ORIGIN_HEADER, data: {} },
      );
      expect(clientApproveBrief.status()).toBe(200);
    } finally {
      await clientContext.close();
    }

    const genPlan = await staffPage.request.post(`/api/v1/organisations/${seeded.orgId}/plans`, {
      headers: ORIGIN_HEADER,
      data: { campaignId: seeded.campaignId },
    });
    expect(genPlan.status()).toBe(201);
    const { plan } = (await genPlan.json()) as { plan: BudgetPlanDto };

    if (mode === 'staff_review') return plan;

    return await staffSendPlanToClient(staffPage, seeded.orgId, plan.id);
  } finally {
    await staffContext.close();
  }
}

async function staffSendPlanToClient(
  staffPage: Page,
  orgId: string,
  planId: string,
): Promise<BudgetPlanDto> {
  const internalApprove = await staffPage.request.post(
    `/api/v1/organisations/${orgId}/plans/${planId}/approve`,
    { headers: ORIGIN_HEADER, data: { internalOnly: true } },
  );
  expect(internalApprove.status()).toBe(200);

  const sendRes = await staffPage.request.post(
    `/api/v1/organisations/${orgId}/plans/${planId}/approve`,
    { headers: ORIGIN_HEADER, data: {} },
  );
  expect(sendRes.status()).toBe(200);
  return ((await sendRes.json()) as { plan: BudgetPlanDto }).plan;
}

const approveButton = (page: Page) => page.getByRole('button', { name: 'Approve', exact: true });
const requestButton = (page: Page) => page.getByRole('button', { name: 'Request changes' });
const dialog = (page: Page) => page.getByRole('dialog');

test.describe('happy paths', () => {
  test('client_review plan shows breakdown, approves via dialog, reloads approved, unlocks Creatives, and shows budget on /app/history', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const orgName = `রংধনু বেকারি ${tag}`;
    const seeded = await seedClientWithCampaign(browser, {
      orgName,
      campaignName: `ঈদ বাজেট ${tag}`,
    });
    await seedApprovedBriefAndPlan(browser, seeded, 'client_review');

    await signInClientViaApi(page, seeded.clientEmail);
    await page.goto(`/app/campaigns/${seeded.campaignId}?org=${seeded.orgId}&step=budget`);
    await expect(pageHeading(page, seeded.campaignName)).toHaveText(seeded.campaignName);

    await expect(page.getByText('Client review', { exact: true })).toHaveText('Client review');
    await expect(page.getByText('Version 1', { exact: true })).toHaveText('Version 1');
    await expect(
      page
        .getByRole('term')
        .filter({ hasText: 'Total budget' })
        .locator('xpath=following-sibling::dd[1]'),
    ).toHaveText('৳30,000.00');
    await expect(
      page
        .getByRole('term')
        .filter({ hasText: 'Duration' })
        .locator('xpath=following-sibling::dd[1]'),
    ).toHaveText('14 days');
    await expect(
      page
        .getByRole('term')
        .filter({ hasText: 'Expected results' })
        .locator('xpath=following-sibling::dd[1]'),
    ).toHaveText('150–250 message conversations');

    const split = page.getByRole('region', { name: 'Budget split by placement' });
    await expect(split.getByRole('row')).toHaveCount(4);
    await expect(split).toContainText('Facebook Feed');
    await expect(split).toContainText('Instagram Feed');
    await expect(split).toContainText('Stories (Facebook and Instagram)');
    await expect(page.getByRole('heading', { name: 'What we found' })).toHaveText('What we found');
    await expect(page.getByText(orgName).first()).toContainText(orgName);

    await approveButton(page).click();
    await expect(
      dialog(page).getByRole('heading', { name: 'Approve your budget plan?' }),
    ).toHaveText('Approve your budget plan?');
    await dialog(page).getByRole('button', { name: 'Approve plan' }).click();
    await expect(page.getByText('Plan approved. Alias is making your creatives.')).toHaveText(
      'Plan approved. Alias is making your creatives.',
    );

    await expect(page.getByText('Approved', { exact: true })).toHaveText('Approved');
    await expect(page.getByText('Plan approved. Creative work is ready to begin.')).toHaveText(
      'Plan approved. Creative work is ready to begin.',
    );
    await expect(approveButton(page)).toHaveCount(0);
    await expect(requestButton(page)).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('Approved', { exact: true })).toHaveText('Approved');
    await expect(page.getByText('Plan approved. Creative work is ready to begin.')).toHaveText(
      'Plan approved. Creative work is ready to begin.',
    );
    await expect(approveButton(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'See your next step' }).click();
    await expect(page).toHaveURL(/step=creatives/);
    await expect(page.locator('[aria-current="step"]')).toContainText('Creatives');
    await expect(page.getByText('No creatives yet')).toHaveText('No creatives yet');

    await page.goto('/app/history');
    const runsRegion = page.getByRole('region', { name: 'Your runs' });
    await runsRegion.getByRole('button', { name: 'Details' }).click();
    await expect(
      runsRegion
        .getByRole('term')
        .filter({ hasText: 'Budget' })
        .locator('xpath=following-sibling::dd[1]'),
    ).toHaveText('৳30,000.00');
  });

  test('request changes requires non-blank comment, sends Bangla + emoji note, hides v2 until staff approve, then shows v2 and older v1 link', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `স্বাদ বেকারি ${tag}`,
      campaignName: `রিভিশন প্ল্যান ${tag}`,
    });
    const v1 = await seedApprovedBriefAndPlan(browser, seeded, 'client_review');

    await signInClientViaApi(page, seeded.clientEmail);
    await page.goto(`/app/campaigns/${seeded.campaignId}?org=${seeded.orgId}&step=budget`);

    await requestButton(page).click();
    await expect(
      dialog(page).getByRole('heading', { name: 'Request changes to your budget plan' }),
    ).toHaveText('Request changes to your budget plan');
    const sendButton = dialog(page).getByRole('button', { name: 'Send request' });
    const commentField = dialog(page).getByRole('textbox', {
      name: 'What would you like changed?',
    });
    await expect(sendButton).toBeDisabled();
    await commentField.fill('   ');
    await expect(sendButton).toBeDisabled();

    await commentField.fill(UNICODE_COMMENT);
    await expect(sendButton).toBeEnabled();
    await sendButton.click();
    await expect(dialog(page)).toHaveCount(0);

    await expect(page.getByText('The Alias team is preparing this')).toHaveText(
      'The Alias team is preparing this',
    );
    await expect(
      page.getByText(
        'Your feedback was sent. The Alias team is preparing your updated budget plan.',
      ),
    ).toHaveText('Your feedback was sent. The Alias team is preparing your updated budget plan.');
    await expect(page.getByText('Changes requested', { exact: true })).toHaveText(
      'Changes requested',
    );
    await expect(page.getByText('Version 1', { exact: true })).toHaveText('Version 1');
    await expect(page.getByText('Your comment', { exact: true })).toHaveText('Your comment');
    await expect(page.locator('blockquote')).toHaveText(UNICODE_COMMENT);
    await expect(approveButton(page)).toHaveCount(0);
    await expect(requestButton(page)).toHaveCount(0);

    // Reload preserves waiting state and hides staff_review v2 per Q1.
    await page.reload();
    await expect(page.getByText('Version 1', { exact: true })).toHaveText('Version 1');
    await expect(page.getByText('Version 2', { exact: true })).toHaveCount(0);

    // Staff approves v2 internally and sends it to the client.
    const staffContext = await browser.newContext();
    try {
      const staffPage = await staffContext.newPage();
      await signInViaApi(staffPage, 'tanvir');
      const listRes = await staffPage.request.get(
        `/api/v1/organisations/${seeded.orgId}/plans?campaignId=${seeded.campaignId}`,
      );
      expect(listRes.status()).toBe(200);
      const { items } = (await listRes.json()) as { items: BudgetPlanDto[] };
      const v2 = items.find((item) => item.version === 2);
      expect(v2).toBeDefined();
      if (!v2) throw new Error('Expected v2 plan after request changes');
      await staffSendPlanToClient(staffPage, seeded.orgId, v2.id);
    } finally {
      await staffContext.close();
    }

    await page.reload();
    await expect(page.getByText('Client review', { exact: true }).first()).toHaveText(
      'Client review',
    );
    await expect(page.getByText('Version 2', { exact: true }).first()).toHaveText('Version 2');
    await expect(page.getByText('Updated based on your previous note')).toHaveText(
      'Updated based on your previous note',
    );
    await expect(page.getByText(UNICODE_COMMENT).first()).toHaveText(UNICODE_COMMENT);
    await expect(page.getByText(`— Revised per feedback: ${UNICODE_COMMENT}`)).toContainText(
      `— Revised per feedback: ${UNICODE_COMMENT}`,
    );

    const earlier = page.getByRole('region', { name: 'Earlier versions' });
    await expect(earlier.getByText('Version 1')).toHaveText('Version 1');
    await expect(earlier.getByText('Changes requested')).toHaveText('Changes requested');
    await earlier.getByRole('link', { name: 'Inspect version' }).click();

    await expect(page).toHaveURL(new RegExp(`plan=${v1.id}`));
    await expect(
      page.getByText('Viewing an older version (v1). Only the latest version can be reviewed.'),
    ).toHaveText('Viewing an older version (v1). Only the latest version can be reviewed.');
    await expect(page.getByText('Version 1', { exact: true }).first()).toHaveText('Version 1');
    await expect(approveButton(page)).toHaveCount(0);
    await expect(requestButton(page)).toHaveCount(0);

    await page.getByRole('link', { name: 'Open latest version (v2)' }).click();
    await expect(page.getByText('Version 2', { exact: true }).first()).toHaveText('Version 2');
    await expect(approveButton(page)).toBeVisible();
  });
});

test.describe('edge cases and accessibility', () => {
  test('fresh campaign shows waiting state and hides staff_review draft plan from client (Q1)', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `Wait Org ${tag}`,
      campaignName: `Wait Campaign ${tag}`,
    });

    await signInClientViaApi(page, seeded.clientEmail);
    await page.goto(`/app/campaigns/${seeded.campaignId}?org=${seeded.orgId}&step=budget`);

    await expect(page.getByText('No budget plan yet')).toHaveText('No budget plan yet');
    await expect(
      page.getByText(
        'We are working out where your budget goes. We will tell you in your chat when it is ready.',
      ),
    ).toHaveText(
      'We are working out where your budget goes. We will tell you in your chat when it is ready.',
    );
    await expect(page.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/app');
    await expect(page.getByRole('link', { name: 'Ask Alias in chat' })).toHaveAttribute(
      'href',
      '/app/chat',
    );
    await expect(approveButton(page)).toHaveCount(0);
    await expect(requestButton(page)).toHaveCount(0);

    // Staff approves brief and generates v1 in staff_review: client still sees waiting state.
    await seedApprovedBriefAndPlan(browser, seeded, 'staff_review');
    await page.reload();
    await expect(page.getByText('No budget plan yet')).toHaveText('No budget plan yet');
    await expect(page.getByText('Version 1', { exact: true })).toHaveCount(0);
    await expect(page.getByText('৳30,000.00')).toHaveCount(0);
    await expect(approveButton(page)).toHaveCount(0);
    await expect(requestButton(page)).toHaveCount(0);
  });

  test("opening another organisation's campaign Budget step shows Page not found", async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const other = await seedClientWithCampaign(browser, {
      orgName: `Secret Bakery ${tag}`,
      campaignName: `Secret Campaign ${tag}`,
    });
    await seedApprovedBriefAndPlan(browser, other, 'client_review');

    const intruder = await seedClientWithCampaign(browser, {
      orgName: `Intruder Org ${tag}`,
      campaignName: `Intruder Campaign ${tag}`,
    });
    await signInClientViaApi(page, intruder.clientEmail);

    await page.goto(`/app/campaigns/${other.campaignId}?org=${other.orgId}&step=budget`);
    await expect(pageHeading(page, 'Page not found')).toHaveText('Page not found');
    await expect(page.getByText('৳30,000.00')).toHaveCount(0);
  });

  test('Budget step has no horizontal overflow at 375px viewport', async ({ page, browser }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `Mobile Bakery ${tag}`,
      campaignName: `Mobile Budget ${tag}`,
    });
    await seedApprovedBriefAndPlan(browser, seeded, 'client_review');

    await signInClientViaApi(page, seeded.clientEmail);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/app/campaigns/${seeded.campaignId}?org=${seeded.orgId}&step=budget`);

    await expect(page.getByRole('region', { name: 'Budget split by placement' })).toBeVisible();
    await expect(approveButton(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on Budget step in ${theme} theme`, async ({
      page,
      browser,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const tag = uniqueSuffix();
      const seeded = await seedClientWithCampaign(browser, {
        orgName: `Axe Bakery ${tag}`,
        campaignName: `Axe Budget ${tag}`,
      });
      await seedApprovedBriefAndPlan(browser, seeded, 'client_review');

      await signInClientViaApi(page, seeded.clientEmail);
      await page.goto(`/app/campaigns/${seeded.campaignId}?org=${seeded.orgId}&step=budget`);

      await expect(page.getByRole('region', { name: 'Budget split by placement' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});
