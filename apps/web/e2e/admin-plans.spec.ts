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
  const clientEmail = `budget-owner-${suffix}@e2e.alias.local`;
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
      primaryOffer: 'Custom celebration cakes',
      primaryObjective: 'Increase WhatsApp and Messenger orders',
      location: 'Dhanmondi, Lalmatia',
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
  test('Budget step lifecycle: fresh disabled state, brief approval enables generate, internal approve, send to client, reload, changes_requested/v2/older version read-only, approved read-only, and Unicode', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const orgName = `কাঁচান বেক হাউস ${tag}`;
    const seeded = await seedClientWithCampaign(browser, {
      orgName,
      campaignName: `ঈদ প্ল্যান ${tag}`,
    });

    await signInViaApi(page, 'tanvir');
    await page.goto(
      `/admin/campaign?organisation=${seeded.orgId}&campaign=${seeded.campaignId}&step=budget`,
    );
    await expect(pageHeading(page, seeded.campaignName)).toHaveText(seeded.campaignName);

    // Fresh campaign without approved brief -> empty Budget step + Generate plan disabled with reason.
    const generateButton = page.getByRole('button', { name: 'Generate plan' });
    await expect(page.getByText('No budget plan yet')).toHaveText('No budget plan yet');
    await expect(
      page.getByText('Approve the campaign brief first before generating a budget plan.'),
    ).toHaveText('Approve the campaign brief first before generating a budget plan.');
    await expect(generateButton).toBeDisabled();
    await expect(generateButton).toHaveAccessibleDescription(
      'Approve the campaign brief first before generating a budget plan.',
    );

    // Approve brief via real API -> Generate plan is enabled and creates v1 in staff_review with Unicode text.
    await approveBriefViaApi(browser, page, seeded);
    await page.reload();
    await expect(generateButton).toBeEnabled();
    await generateButton.click();

    await expect(page.getByRole('heading', { name: 'Budget plan v1' })).toHaveText(
      'Budget plan v1',
    );
    await expect(page.getByText('Staff review').first()).toHaveText('Staff review');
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
        .filter({ hasText: 'Expected messages' })
        .locator('xpath=following-sibling::dd[1]'),
    ).toHaveText('150 to 250 conversations');
    const split = page.getByRole('region', { name: 'Budget split by placement' });
    await expect(split.getByRole('row')).toHaveCount(4);
    await expect(split).toContainText('Facebook Feed');
    await expect(split).toContainText('Instagram Feed');
    await expect(split).toContainText('Stories');
    await expect(page.getByRole('heading', { name: 'Research summary' })).toHaveText(
      'Research summary',
    );
    await expect(page.getByText(orgName).first()).toHaveText(orgName);

    // Staff internal approval keeps staff_review, then Send to client transitions to client_review.
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(
      page.getByText('Approved internally. Click Send to client when ready.'),
    ).toHaveText('Approved internally. Click Send to client when ready.');
    await expect(page.getByText('Approved', { exact: true })).toHaveText('Approved');
    await expect(page.getByText('Staff review').first()).toHaveText('Staff review');

    await page.getByRole('button', { name: 'Send to client' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
    await expect(page.getByText('Plan sent to the client.')).toHaveText('Plan sent to the client.');
    await expect(page.getByText('Client review').first()).toHaveText('Client review');
    await expect(page.getByText('Waiting for the client to approve the plan.')).toHaveText(
      'Waiting for the client to approve the plan.',
    );

    // Reload preserves read-only client_review state.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Budget plan v1' })).toHaveText(
      'Budget plan v1',
    );
    await expect(page.getByText('Client review').first()).toHaveText('Client review');
    await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);

    // Client requests changes (Unicode comment) -> v2 in staff_review, v1 read-only with comment + link to v2.
    const v1Plan = (
      (await (
        await page.request.get(
          `/api/v1/organisations/${seeded.orgId}/campaigns/${seeded.campaignId}/plan`,
        )
      ).json()) as { plan: BudgetPlanDto }
    ).plan;
    const unicodeComment = 'সন্ধ্যার জন্য স্টোরিজে আরও বাজেট দিন 🎂';
    const clientCtx = await browser.newContext();
    try {
      await clientCtx.request.post('/api/auth/sign-in/email', {
        headers: ORIGIN_HEADER,
        data: { email: seeded.clientEmail, password: E2E_PASSWORD },
      });
      const chgRes = await clientCtx.request.post(
        `/api/v1/organisations/${seeded.orgId}/plans/${v1Plan.id}/request-changes`,
        { headers: ORIGIN_HEADER, data: { comment: unicodeComment } },
      );
      expect(chgRes.status()).toBe(200);
    } finally {
      await clientCtx.close();
    }

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Budget plan v2' })).toHaveText(
      'Budget plan v2',
    );
    await expect(page.getByText(unicodeComment).first()).toHaveText(unicodeComment);

    await page.getByRole('link', { name: 'Inspect version' }).click();
    await expect(page.getByRole('heading', { name: 'Budget plan v1' })).toHaveText(
      'Budget plan v1',
    );
    await expect(page.getByText('Changes requested').first()).toHaveText('Changes requested');
    await expect(
      page.getByText('Viewing an older version (v1). Only the latest version can be reviewed.'),
    ).toHaveText('Viewing an older version (v1). Only the latest version can be reviewed.');
    await expect(page.locator('blockquote')).toHaveText(unicodeComment);
    await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

    await page.getByRole('link', { name: 'Open latest version (v2)' }).click();
    await expect(page.getByRole('heading', { name: 'Budget plan v2' })).toHaveText(
      'Budget plan v2',
    );

    // Send v2 to client and client approves -> approved read-only state.
    await page.getByRole('button', { name: 'Send to client' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
    await expect(page.getByText('Client review').first()).toHaveText('Client review');

    const v2Plan = (
      (await (
        await page.request.get(
          `/api/v1/organisations/${seeded.orgId}/campaigns/${seeded.campaignId}/plan`,
        )
      ).json()) as { plan: BudgetPlanDto }
    ).plan;
    const approveCtx = await browser.newContext();
    try {
      await approveCtx.request.post('/api/auth/sign-in/email', {
        headers: ORIGIN_HEADER,
        data: { email: seeded.clientEmail, password: E2E_PASSWORD },
      });
      const appRes = await approveCtx.request.post(
        `/api/v1/organisations/${seeded.orgId}/plans/${v2Plan.id}/approve`,
        { headers: ORIGIN_HEADER, data: {} },
      );
      expect(appRes.status()).toBe(200);
    } finally {
      await approveCtx.close();
    }

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Budget plan v2' })).toHaveText(
      'Budget plan v2',
    );
    await expect(page.getByText('Approved').first()).toHaveText('Approved');
    await expect(page.getByText('Approved by the client. Ready to move to creatives.')).toHaveText(
      'Approved by the client. Ready to move to creatives.',
    );
    await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  });
});

test.describe('accessibility and mobile layout', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`axe WCAG 2.2 AA and 375px layout pass on campaign Budget step (${theme})`, async ({
      page,
      browser,
    }) => {
      const tag = uniqueSuffix();
      const seeded = await seedClientWithCampaign(browser, {
        orgName: `Axe Budget Org ${tag}`,
        campaignName: `Axe Budget ${tag}`,
      });
      await signInViaApi(page, 'tanvir');
      await approveBriefViaApi(browser, page, seeded);

      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: 375, height: 812 });

      await page.goto(
        `/admin/campaign?organisation=${seeded.orgId}&campaign=${seeded.campaignId}&step=budget`,
      );
      await page.getByRole('button', { name: 'Generate plan' }).click();
      await expect(page.getByRole('heading', { name: 'Budget plan v1' })).toHaveText(
        'Budget plan v1',
      );
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
    });
  }
});
