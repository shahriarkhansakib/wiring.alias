import type { BriefDto, CampaignDto, Organisation } from '@alias/contracts';
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
} from './support';

// PR 8 — Admin Brief Review, Brief Version History, Admin/Client Campaign Brief steps, and
// two-sided D6 workflow backed by the real Briefs API & PostgreSQL.

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };
const CHANGE_COMMENT = 'Please highlight weekend pre-orders and add Eid cookie boxes.';

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function seedClientWithCampaign(
  browser: Browser,
  options: { orgName: string; campaignName: string },
): Promise<{
  orgId: string;
  orgName: string;
  campaignId: string;
  campaignName: string;
  clientEmail: string;
}> {
  const suffix = uniqueSuffix();
  const clientEmail = `brief-owner-${suffix}@e2e.alias.local`;
  const clientContext = await browser.newContext();
  try {
    const signUp = await clientContext.request.post('/api/auth/sign-up/email', {
      headers: ORIGIN_HEADER,
      data: { name: `Owner ${suffix}`, email: clientEmail, password: E2E_PASSWORD },
    });
    expect(signUp.ok(), `sign-up failed with ${signUp.status()}`).toBe(true);

    const orgRes = await clientContext.request.post('/api/v1/organisations', {
      headers: ORIGIN_HEADER,
      data: { name: options.orgName },
    });
    expect(orgRes.status()).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: Organisation };

    const campRes = await clientContext.request.post(
      `/api/v1/organisations/${organisation.id}/campaigns`,
      {
        headers: ORIGIN_HEADER,
        data: { name: options.campaignName },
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

async function signInAsClient(page: Page, email: string) {
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-in/email', {
    headers: ORIGIN_HEADER,
    data: { email, password: E2E_PASSWORD },
  });
  expect(res.ok(), `client sign-in failed: ${res.status()}`).toBe(true);
}

test.describe('happy paths', () => {
  test('full two-sided D6 brief workflow: generate v1, internal approve, send to client, change request, immutable v2, client approve', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `Bake Brief ${tag}`,
      campaignName: `Eid Box Launch ${tag}`,
    });

    // 1. Campaign without required client facts shows the 409 missing-facts list.
    await signInViaApi(page, 'tanvir');
    await page.goto(
      `/admin/campaign?organisation=${seeded.orgId}&campaign=${seeded.campaignId}&step=brief`,
    );
    await expect(pageHeading(page, seeded.campaignName)).toBeVisible();
    await expect(page.getByText('No brief yet')).toBeVisible();
    await page.getByRole('button', { name: 'Generate brief' }).click();

    const missingAlert = page
      .getByRole('alert')
      .filter({ hasText: 'Missing required client facts' });
    await expect(missingAlert).toBeVisible();
    await expect(missingAlert).toContainText('Offer (product, service, or primary offer)');
    await expect(missingAlert).toContainText('Campaign goal (primary objective or desired result)');
    await expect(missingAlert).toContainText('Target audience areas (location)');
    await expect(missingAlert).toContainText('Total campaign budget');
    await expect(missingAlert).toContainText('Target campaign duration');
    // This client has no conversation, so there is nothing to open in the Inbox yet.
    await expect(missingAlert).toContainText('This client has no conversation yet.');
    await expect(missingAlert.getByRole('link')).toHaveCount(0);

    // 2. Fill the five required client facts -> generating again clears the missing list and creates Brief v1.
    const factPatch = await page.request.patch(
      `/api/v1/organisations/${seeded.orgId}/client-facts`,
      {
        headers: ORIGIN_HEADER,
        data: {
          productName: 'Artisan Eid Cake Box',
          primaryObjective: 'Drive Eid pre-order inbox inquiries',
          location: 'Dhanmondi, Lalmatia',
          totalBudget: 3_000_000,
          targetDuration: '14 days',
        },
      },
    );
    expect(factPatch.ok()).toBe(true);

    await page.getByRole('button', { name: 'Generate brief' }).click();

    await expect(page.getByRole('heading', { name: 'Brief v1' })).toBeVisible();
    await expect(page.getByText('Missing required client facts')).toHaveCount(0);
    await expect(page.getByText('Staff review').first()).toBeVisible();
    // Shown as the offer and, without a selling point, as the key message.
    await expect(
      page.getByRole('definition').filter({ hasText: 'Artisan Eid Cake Box' }),
    ).toHaveCount(2);
    await expect(page.getByText('৳30,000.00').first()).toBeVisible();
    await expect(page.getByText('1 version')).toBeVisible();

    // 3. Before staff send v1, the client MUST NOT see staff_review brief (Q1 visibility rule).
    const clientContext = await browser.newContext();
    const clientPage = await clientContext.newPage();
    try {
      await signInAsClient(clientPage, seeded.clientEmail);
      await clientPage.goto(`/app/campaigns/${seeded.campaignId}?org=${seeded.orgId}&step=brief`);
      await expect(clientPage.getByText('Waiting for Alias to prepare your brief')).toBeVisible();
      await expect(clientPage.getByText('Artisan Eid Cake Box')).toHaveCount(0);

      // Direct API read by client returns 0 visible briefs.
      const visibleRes = await clientPage.request.get(
        `/api/v1/organisations/${seeded.orgId}/briefs?campaignId=${seeded.campaignId}`,
      );
      expect(visibleRes.status()).toBe(200);
      expect(((await visibleRes.json()) as { total: number }).total).toBe(0);

      // 4. Staff opens /admin/briefs/[id], tests internal sign-off, cancel dialog, and Send to client.
      await page.getByRole('link', { name: 'Open full brief' }).click();
      await expect(page).toHaveURL(/\/admin\/briefs\/[0-9a-f-]{36}\?organisation=/);
      await expect(pageHeading(page, 'Brief review')).toBeVisible();
      await expect(page.getByText('Version 1 of 1')).toBeVisible();

      const v1Url = page.url();

      await page.getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(
        page.getByText('Approved internally. Click Send to client when ready.'),
      ).toBeVisible();
      await expect(page.getByText('Approved', { exact: true })).toBeVisible();
      await expect(page.getByText('Staff review').first()).toBeVisible();

      // Cancelling Send to client leaves status in staff_review.
      await page.getByRole('button', { name: 'Send to client' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page.getByText('Staff review').first()).toBeVisible();

      // Confirming Send to client transitions v1 -> client_review.
      await page.getByRole('button', { name: 'Send to client' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
      await expect(page.getByText('Brief sent to the client.')).toBeVisible();
      await expect(page.getByText('Client review').first()).toBeVisible();
      await expect(page.getByText("Waiting for the client's decision.")).toBeVisible();
      await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);

      // 5. Client reloads -> sees v1 in client_review, validates empty comment, then requests changes.
      await clientPage.reload();
      await expect(clientPage.getByText('Version 1')).toBeVisible();
      await expect(clientPage.getByText('Client review', { exact: true })).toBeVisible();

      await clientPage.getByRole('button', { name: 'Request changes' }).click();
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
      await expect(
        clientPage.getByText("Write what you'd like changed before sending."),
      ).toBeVisible();

      await clientPage
        .getByRole('dialog')
        .getByRole('textbox', { name: 'What would you like changed?' })
        .fill(CHANGE_COMMENT);
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
      await expect(
        clientPage.getByText('Your request was sent. Alias is updating your brief.'),
      ).toBeVisible();

      // Client sees waiting state and immutable v1 in Earlier versions with their comment.
      await expect(clientPage.getByText('The Alias team is preparing this')).toBeVisible();
      const earlierV1 = clientPage.getByRole('region', { name: 'Version 1' });
      await expect(earlierV1.getByText('Changes requested')).toBeVisible();
      await expect(earlierV1.getByText(CHANGE_COMMENT)).toBeVisible();

      // 6. Staff reloads v1 URL -> v1 is read-only historical version + links to current v2.
      await page.goto(v1Url);
      await expect(page.getByText('Version 1 of 2')).toBeVisible();
      await expect(page.getByText('The current one is version 2.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

      // Brief version history lists Version 2 (Latest) above Version 1 (Viewing).
      const historyCard = page.locator('[aria-labelledby="brief-version-history-title"]');
      await expect(page.getByText('2 versions')).toBeVisible();
      await expect(historyCard.locator('ol li').nth(0)).toContainText('Version 2');
      await expect(historyCard.locator('ol li').nth(0)).toContainText('Latest');
      await expect(historyCard.locator('ol li').nth(1)).toContainText('Version 1');
      await expect(historyCard.locator('ol li').nth(1)).toContainText(CHANGE_COMMENT);

      await page.getByRole('link', { name: 'Open the current version' }).click();
      await expect(page.getByText('Version 2 of 2')).toBeVisible();
      await expect(page.getByText('The client asked for changes to version 1')).toBeVisible();
      await expect(page.getByText(CHANGE_COMMENT).first()).toBeVisible();

      // Historical v1 remains accessible from history list as "Inspect version".
      await expect(
        historyCard.locator('ol li').nth(1).getByRole('link', { name: 'Inspect version' }),
      ).toBeVisible();

      // Staff sends v2 to client.
      await page.getByRole('button', { name: 'Send to client' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
      await expect(page.getByText('Brief sent to the client.')).toBeVisible();

      // 7. Client approves v2 -> Brief completes and Stepper advances to Budget.
      await clientPage.reload();
      await expect(clientPage.getByText('Version 2 · Version 1: changes requested')).toBeVisible();
      await expect(clientPage.getByText('Updated based on your previous note')).toBeVisible();
      await clientPage.getByRole('button', { name: 'Approve', exact: true }).click();
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Approve brief' }).click();
      await expect(
        clientPage.getByText('Brief approved. Alias is planning your budget.'),
      ).toBeVisible();
      await expect(clientPage.locator('[aria-current="step"]')).toContainText('Budget');

      // Navigating back to Brief step shows Approved read-only state and "See your next step".
      await clientPage.getByRole('button', { name: 'Brief (completed)' }).click();
      await expect(clientPage.getByText('Approved', { exact: true })).toBeVisible();
      await expect(clientPage.getByRole('button', { name: 'See your next step' })).toBeVisible();
    } finally {
      await clientContext.close();
    }
  });
});

test.describe('edge and error cases', () => {
  test('invalid or non-existent brief id renders Page not found, and API errors show Retry', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `Retry Brief ${tag}`,
      campaignName: `Retry Campaign ${tag}`,
    });

    await signInViaApi(page, 'nusrat');
    await page.request.patch(`/api/v1/organisations/${seeded.orgId}/client-facts`, {
      headers: ORIGIN_HEADER,
      data: {
        primaryOffer: 'Artisan gift boxes',
        primaryObjective: 'Increase online orders',
        location: 'Chattogram',
        totalBudget: 2_000_000,
        targetDuration: '14 days',
      },
    });
    const genRes = await page.request.post(`/api/v1/organisations/${seeded.orgId}/briefs`, {
      headers: ORIGIN_HEADER,
      data: { campaignId: seeded.campaignId },
    });
    expect(genRes.status()).toBe(201);
    const { brief } = (await genRes.json()) as { brief: BriefDto };

    // Unknown or non-UUID brief id shows Page not found.
    await page.goto('/admin/briefs/no-such-brief');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
    await page.goto(
      `/admin/briefs/99999999-9999-4999-8999-999999999999?organisation=${seeded.orgId}`,
    );
    await expect(pageHeading(page, 'Page not found')).toBeVisible();

    // 500 on brief review load shows ErrorState with working Try again.
    let failReview = true;
    await page.route(
      `**/api/v1/organisations/${seeded.orgId}/briefs/${brief.id}`,
      async (route) => {
        if (failReview) {
          failReview = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Load failed' } }),
          });
          return;
        }
        await route.continue();
      },
    );

    await page.goto(`/admin/briefs/${brief.id}?organisation=${seeded.orgId}`);
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Version 1 of 1')).toBeVisible();
  });

  test('a duration without a number is named as missing, and staff can correct it in the Inbox', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientWithCampaign(browser, {
      orgName: `Until Eid ${tag}`,
      campaignName: `Until Eid Campaign ${tag}`,
    });

    const clientContext = await browser.newContext();
    try {
      const clientPage = await clientContext.newPage();
      await signInAsClient(clientPage, seeded.clientEmail);
      const conversation = await clientPage.request.post(
        `/api/v1/organisations/${seeded.orgId}/conversations`,
        { headers: ORIGIN_HEADER, data: { channel: 'website' } },
      );
      expect(conversation.status()).toBe(201);
    } finally {
      await clientContext.close();
    }

    await signInViaApi(page, 'tanvir');
    const facts = await page.request.patch(`/api/v1/organisations/${seeded.orgId}/client-facts`, {
      headers: ORIGIN_HEADER,
      data: {
        primaryOffer: 'Clay dinner sets',
        primaryObjective: 'More WhatsApp orders',
        location: 'Khulna',
        totalBudget: 1_500_000,
        targetDuration: 'Until Eid',
      },
    });
    expect(facts.ok()).toBe(true);

    const briefStepUrl = `/admin/campaign?organisation=${seeded.orgId}&campaign=${seeded.campaignId}&step=brief`;
    await page.goto(briefStepUrl);
    await page.getByRole('button', { name: 'Generate brief' }).click();
    const missingAlert = page
      .getByRole('alert')
      .filter({ hasText: 'Missing required client facts' });
    await expect(missingAlert.getByRole('listitem')).toHaveText([
      'Target campaign duration in days or weeks, for example 14 days',
    ]);

    await missingAlert.getByRole('link', { name: 'Edit client facts in Inbox' }).click();
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    await panel.getByRole('button', { name: 'Edit Duration' }).click();
    const duration = panel.getByRole('textbox', { name: 'Value for Duration' });
    await expect(duration).toHaveValue('Until Eid');
    await duration.fill('14 days');
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel.getByText('14 days', { exact: true })).toBeVisible();

    await page.goto(briefStepUrl);
    await page.getByRole('button', { name: 'Generate brief' }).click();
    await expect(page.getByRole('heading', { name: 'Brief v1' })).toBeVisible();
    // Without a selling point, the key message is the client's own offer.
    await expect(page.getByRole('definition').filter({ hasText: 'Clay dinner sets' })).toHaveCount(
      2,
    );
  });

  test('enforces cross-tenant isolation, Q1 draft hiding, and role permissions via API and UI', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const orgA = await seedClientWithCampaign(browser, {
      orgName: `Tenant A ${tag}`,
      campaignName: `Campaign A ${tag}`,
    });
    const orgB = await seedClientWithCampaign(browser, {
      orgName: `Tenant B ${tag}`,
      campaignName: `Campaign B ${tag}`,
    });

    // Staff generates a brief on Tenant A (starts in staff_review).
    await signInViaApi(page, 'tanvir');
    await page.request.patch(`/api/v1/organisations/${orgA.orgId}/client-facts`, {
      headers: ORIGIN_HEADER,
      data: {
        primaryOffer: 'Leather satchels',
        primaryObjective: 'Drive WhatsApp orders',
        location: 'Chattogram',
        totalBudget: 2_500_000,
        targetDuration: '14 days',
      },
    });
    const genRes = await page.request.post(`/api/v1/organisations/${orgA.orgId}/briefs`, {
      headers: ORIGIN_HEADER,
      data: { campaignId: orgA.campaignId },
    });
    expect(genRes.status()).toBe(201);
    const { brief: draftBrief } = (await genRes.json()) as { brief: BriefDto };

    // Platform staff cannot access client workspace or submit client-only change requests.
    const staffChangeReq = await page.request.post(
      `/api/v1/organisations/${orgA.orgId}/briefs/${draftBrief.id}/request-changes`,
      {
        headers: ORIGIN_HEADER,
        data: { comment: 'Staff cannot request changes' },
      },
    );
    expect(staffChangeReq.status()).toBe(403);

    await page.goto(`/app/campaigns/${orgA.campaignId}?org=${orgA.orgId}`);
    await expect(page.getByText("You don't have access to this area")).toBeVisible();

    // Client B cannot access Tenant A's brief or campaign.
    await signInAsClient(page, orgB.clientEmail);
    const crossBrief = await page.request.get(
      `/api/v1/organisations/${orgA.orgId}/briefs/${draftBrief.id}`,
    );
    expect(crossBrief.status()).toBe(404);
    await page.goto(`/app/campaigns/${orgA.campaignId}`);
    await expect(pageHeading(page, 'Page not found')).toBeVisible();

    // Client A cannot generate briefs, internal-approve, or read hidden staff_review brief by id.
    await signInAsClient(page, orgA.clientEmail);
    const clientGen = await page.request.post(`/api/v1/organisations/${orgA.orgId}/briefs`, {
      headers: ORIGIN_HEADER,
      data: { campaignId: orgA.campaignId },
    });
    expect(clientGen.status()).toBe(403);

    const hiddenBriefGet = await page.request.get(
      `/api/v1/organisations/${orgA.orgId}/briefs/${draftBrief.id}`,
    );
    expect(hiddenBriefGet.status()).toBe(404);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe WCAG 2.2 AA and 375px layout pass on /admin/briefs/[id] in ${theme} theme`, async ({
      page,
      browser,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const tag = uniqueSuffix();
      const seeded = await seedClientWithCampaign(browser, {
        orgName: `Axe Brief ${tag}`,
        campaignName: `Axe Campaign ${tag}`,
      });

      await signInViaApi(page, 'nusrat');
      await page.request.patch(`/api/v1/organisations/${seeded.orgId}/client-facts`, {
        headers: ORIGIN_HEADER,
        data: {
          primaryOffer: 'Seasonal bakery collection',
          primaryObjective: 'Increase online orders',
          location: 'Dhanmondi',
          totalBudget: 2_000_000,
          targetDuration: '14 days',
        },
      });
      const genRes = await page.request.post(`/api/v1/organisations/${seeded.orgId}/briefs`, {
        headers: ORIGIN_HEADER,
        data: { campaignId: seeded.campaignId },
      });
      expect(genRes.status()).toBe(201);
      const { brief } = (await genRes.json()) as { brief: BriefDto };

      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`/admin/briefs/${brief.id}?organisation=${seeded.orgId}`);
      await expect(pageHeading(page, 'Brief review')).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
    });
  }
});
