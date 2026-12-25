import type { CampaignDto, Organisation } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD, pageHeading, signInViaApi } from './support';

// Full end-to-end campaign journey against the real API and PostgreSQL (Issue #187).
// Uses independent browser contexts for client, staff, and a second isolated client, with zero
// browser demo-store seeding and zero `page.route` mocks.

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpClientViaUi(
  page: Page,
  input: { name: string; email: string; workspaceName: string },
): Promise<Organisation> {
  await page.goto('/sign-up');
  await expect(pageHeading(page, 'Create an account')).toBeVisible();
  await page.getByLabel('Full name').fill(input.name);
  await page.getByLabel('Email').fill(input.email);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL('/app');
  await expect(page.getByRole('heading', { name: 'Create your first workspace' })).toBeVisible();
  await page.getByLabel('Workspace name').fill(input.workspaceName);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByText(`Active workspace: ${input.workspaceName}`)).toBeVisible();

  const orgsRes = await page.request.get('/api/v1/organisations?page=1&limit=10');
  expect(orgsRes.status()).toBe(200);
  const { items } = (await orgsRes.json()) as { items: Organisation[] };
  const created = items.find((org) => org.name === input.workspaceName);
  if (!created) {
    throw new Error(`Created organisation "${input.workspaceName}" was not returned by API`);
  }
  return created;
}

async function staffSendToClient(page: Page, toastText: string): Promise<void> {
  await page.getByRole('button', { name: 'Send to client' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
  await expect(page.getByText(toastText).last()).toBeVisible();
}

test.describe('full journey on the real API', () => {
  test('client and staff complete the full campaign lifecycle with approval gating, budget revision, reload persistence, and second-client isolation', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const suffix = uniqueSuffix();
    const orgName = `Journey Bakery ${suffix}`;
    const campaignName = `Eid Cake Launch ${suffix}`;
    const budgetChangeNote = 'Please shift more budget to Stories for Eid evening orders.';

    const clientContext = await browser.newContext();
    const staffContext = await browser.newContext();
    const secondClientContext = await browser.newContext();

    try {
      const clientPage = await clientContext.newPage();
      const staffPage = await staffContext.newPage();
      const secondClientPage = await secondClientContext.newPage();

      // 1-2. Client signs up and creates a workspace through the real UI.
      const org = await signUpClientViaUi(clientPage, {
        name: `Journey Owner ${suffix}`,
        email: `journey-owner-${suffix}@e2e.alias.local`,
        workspaceName: orgName,
      });

      // 3. Client creates a campaign on /app/campaigns.
      await clientPage.goto(`/app/campaigns?org=${org.id}`);
      await expect(pageHeading(clientPage, 'Campaigns')).toBeVisible();
      await clientPage.getByRole('button', { name: 'New campaign' }).first().click();
      const campDialog = clientPage.getByRole('dialog');
      await campDialog.getByLabel('Campaign name').fill(campaignName);
      await campDialog.getByRole('button', { name: 'Create campaign' }).click();
      await expect(clientPage).toHaveURL(/\/app\/campaigns\/[0-9a-f-]{36}/);
      await expect(pageHeading(clientPage, campaignName)).toBeVisible();

      const campsRes = await clientPage.request.get(
        `/api/v1/organisations/${org.id}/campaigns?page=1&limit=10`,
      );
      expect(campsRes.status()).toBe(200);
      const campaign = ((await campsRes.json()) as { items: CampaignDto[] }).items.find(
        (c) => c.name === campaignName,
      );
      if (!campaign) {
        throw new Error(`Created campaign "${campaignName}" was not returned by API`);
      }

      // 4. Client completes a real conversation turn on /app/chat.
      await clientPage.goto(`/app/chat?org=${org.id}`);
      await expect(pageHeading(clientPage, 'Inbox')).toBeVisible();
      await clientPage.getByRole('button', { name: 'Start a conversation' }).click();
      const chatLog = clientPage.getByRole('log', { name: 'Conversation with Alias' });
      await expect(chatLog.locator('[data-author="ai"]')).toHaveCount(1);
      await clientPage
        .getByRole('textbox', { name: 'Message Alias' })
        .fill('We sell custom Eid cakes in Dhaka with a 30,000 BDT budget for 14 days.');
      await clientPage.getByRole('button', { name: 'Send' }).click();
      await expect(chatLog.locator('[data-author="ai"]')).toHaveCount(2);

      // Sign staff into an isolated browser context.
      await signInViaApi(staffPage, 'tanvir');

      // 5-7. Brief: hidden from client until staff sends -> staff generates & sends -> client approves.
      const clientCampaignUrl = `/app/campaigns/${campaign.id}?org=${org.id}`;
      const staffCampaignUrl = `/admin/campaign?organisation=${org.id}&campaign=${campaign.id}`;

      await clientPage.goto(`${clientCampaignUrl}&step=brief`);
      await expect(clientPage.getByText('Waiting for Alias to prepare your brief')).toBeVisible();

      await staffPage.goto(`${staffCampaignUrl}&step=brief`);
      await staffPage.getByRole('button', { name: 'Generate brief' }).click();
      await expect(
        staffPage.getByRole('alert').filter({ hasText: 'Missing required client facts' }),
      ).toBeVisible();

      const initialFactPatch = await staffPage.request.patch(
        `/api/v1/organisations/${org.id}/client-facts`,
        {
          headers: { origin: 'http://localhost:3100' },
          data: {
            primaryOffer: 'Custom Eid cakes and gift boxes',
            primaryObjective: 'Increase Facebook and Instagram cake orders',
            location: 'Dhanmondi, Mohammadpur, Lalmatia',
            totalBudget: 3_000_000,
            targetDuration: '14 days',
          },
        },
      );
      expect(initialFactPatch.ok()).toBe(true);

      await staffPage.getByRole('button', { name: 'Generate brief' }).click();
      await expect(staffPage.getByRole('heading', { name: 'Brief v1' })).toBeVisible();
      await expect(staffPage.getByText('Missing required client facts')).toHaveCount(0);

      // Before staff approval/send, client still cannot see Brief v1.
      await clientPage.reload();
      await expect(clientPage.getByText('Waiting for Alias to prepare your brief')).toBeVisible();
      await expect(clientPage.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

      await staffSendToClient(staffPage, 'Brief sent to the client.');

      await clientPage.reload();
      await expect(clientPage.getByText('Version 1', { exact: true })).toBeVisible();
      // The client reads the facts they gave, not invented ones.
      const briefDetails = clientPage.getByRole('definition');
      for (const fact of [
        'Custom Eid cakes and gift boxes',
        'Increase Facebook and Instagram cake orders',
        'Dhanmondi',
      ]) {
        await expect(briefDetails.filter({ hasText: fact }).first()).toBeVisible();
      }
      await clientPage.getByRole('button', { name: 'Approve', exact: true }).click();
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Approve brief' }).click();
      await expect(clientPage.getByText('Approved', { exact: true })).toBeVisible();

      // 8-11. Budget plan: staff generates v1 -> client requests changes -> staff sends v2 -> v2 replaces v1 -> client approves v2.
      await staffPage.goto(`${staffCampaignUrl}&step=budget`);
      await staffPage.getByRole('button', { name: 'Generate plan' }).click();
      await expect(staffPage.getByRole('heading', { name: 'Budget plan v1' })).toBeVisible();

      // Unapproved v1 is hidden from client.
      await clientPage.goto(`${clientCampaignUrl}&step=budget`);
      await expect(clientPage.getByText('No budget plan yet')).toBeVisible();

      await staffSendToClient(staffPage, 'Plan sent to the client.');

      await clientPage.reload();
      await expect(clientPage.getByText('Version 1', { exact: true })).toBeVisible();
      await clientPage.getByRole('button', { name: 'Request changes' }).click();
      const budgetChangeDialog = clientPage.getByRole('dialog');
      await budgetChangeDialog
        .getByRole('textbox', { name: 'What would you like changed?' })
        .fill(budgetChangeNote);
      await budgetChangeDialog.getByRole('button', { name: 'Send request' }).click();
      await expect(clientPage.getByText('The Alias team is preparing this')).toBeVisible();

      await staffPage.reload();
      await expect(staffPage.getByRole('heading', { name: 'Budget plan v2' })).toBeVisible();
      await expect(staffPage.getByText(budgetChangeNote).first()).toBeVisible();

      // Before staff sends v2, client still cannot approve v2.
      await clientPage.reload();
      await expect(clientPage.getByText('The Alias team is preparing this')).toBeVisible();
      await expect(clientPage.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

      await staffSendToClient(staffPage, 'Plan sent to the client.');

      await clientPage.reload();
      await expect(clientPage.getByText('Version 2', { exact: true }).first()).toBeVisible();
      await clientPage.getByRole('button', { name: 'Approve', exact: true }).click();
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Approve plan' }).click();
      await expect(clientPage.getByText('Approved', { exact: true }).first()).toBeVisible();

      // Reload persistence mid-journey.
      await clientPage.reload();
      await expect(clientPage.getByText('Version 2', { exact: true }).first()).toBeVisible();
      await expect(clientPage.getByText('Approved', { exact: true }).first()).toBeVisible();

      // 12-14. Creatives: staff generates & sends -> hidden until sent -> client approves all.
      await staffPage.goto(`${staffCampaignUrl}&step=creatives`);
      await staffPage.getByRole('button', { name: 'Generate creatives' }).click();
      await expect(staffPage.getByRole('heading', { name: 'Creatives v1' })).toBeVisible();
      await expect(
        staffPage.getByRole('list', { name: 'Creatives v1' }).getByRole('listitem'),
      ).toHaveCount(4);

      await clientPage.goto(`${clientCampaignUrl}&step=creatives`);
      await expect(clientPage.getByText('No creatives yet')).toBeVisible();

      await staffSendToClient(staffPage, 'Creatives sent to the client.');

      await clientPage.reload();
      await expect(
        clientPage.getByRole('list', { name: 'Your creatives' }).getByRole('listitem'),
      ).toHaveCount(4);
      await clientPage.getByRole('button', { name: 'Approve all' }).click();
      await clientPage.getByRole('dialog').getByRole('button', { name: 'Approve all' }).click();
      await expect(clientPage.getByRole('button', { name: 'See your next step' })).toBeVisible();

      // 15. Client connects simulated Meta in /app/settings.
      await clientPage.goto(`/app/settings?org=${org.id}`);
      await clientPage.getByRole('button', { name: 'Connect Meta', exact: true }).click();
      const metaDialog = clientPage.getByRole('dialog');
      await metaDialog.getByRole('button', { name: 'Continue' }).click();
      await metaDialog.getByLabel('Ad account name').fill('Journey Ads Account');
      await metaDialog.getByLabel('Ad account ID').fill(`act_${suffix}`);
      await metaDialog.getByLabel('Facebook Page name').fill('Journey Bakery Page');
      await metaDialog.getByRole('button', { name: 'Connect', exact: true }).click();
      await expect(clientPage.getByText('Meta connected.')).toBeVisible();

      // 16. Staff publishes campaign on /admin/campaign Live step.
      await staffPage.goto(`${staffCampaignUrl}&step=live`);
      await staffPage.getByRole('button', { name: 'Publish campaign' }).click();
      await expect(staffPage.getByText('Campaign published.')).toBeVisible();
      await expect(staffPage.getByText('Live', { exact: true }).first()).toBeVisible();

      // Before results are entered, client sees Waiting/empty results state.
      await clientPage.goto(`${clientCampaignUrl}&step=live`);
      await expect(clientPage.getByText('Live', { exact: true }).first()).toBeVisible();
      await expect(clientPage.getByText('No results recorded yet')).toBeVisible();

      // 17-18. Staff manually enters campaign results -> client sees approved results.
      await staffPage.getByLabel('Period start').fill('2026-12-01');
      await staffPage.getByLabel('Period end').fill('2026-12-14');
      await staffPage.getByLabel('Spend (BDT)').fill('15000');
      await staffPage.getByLabel('Impressions').fill('25000');
      await staffPage.getByLabel('Clicks').fill('1250');
      await staffPage.getByLabel('Messages').fill('180');
      await staffPage.getByRole('button', { name: 'Save results' }).click();
      await expect(staffPage.getByText('Results saved.')).toBeVisible();

      await clientPage.reload();
      await expect(clientPage.getByText('25,000', { exact: true })).toBeVisible();
      await expect(clientPage.getByText('1,250', { exact: true })).toBeVisible();
      await expect(clientPage.getByText('180', { exact: true })).toBeVisible();
      await expect(clientPage.getByText('5%', { exact: true })).toBeVisible();

      // Second-client isolation: sign up a second client simultaneously and verify zero visibility.
      await signUpClientViaUi(secondClientPage, {
        name: `Isolated Owner ${suffix}`,
        email: `isolated-owner-${suffix}@e2e.alias.local`,
        workspaceName: `Isolated Studio ${suffix}`,
      });

      await secondClientPage.goto('/app/chat');
      await expect(secondClientPage.getByText('No conversation yet')).toBeVisible();

      await secondClientPage.goto(`/app/campaigns/${campaign.id}`);
      await expect(pageHeading(secondClientPage, 'Page not found')).toBeVisible();

      // Staff-only analysis never reaches the client.
      const insightsPath = `/api/v1/organisations/${org.id}/campaigns/${campaign.id}/insights`;
      const clientInsights = await clientPage.request.get(insightsPath);
      expect(clientInsights.status()).toBe(200);
      const insightsText = await clientInsights.text();
      expect(insightsText).not.toContain('findings');
      expect(insightsText).not.toContain('recommendations');

      // The owner can read every path first, so a 404 below means "hidden", not "no such route".
      for (const path of [
        `/api/v1/organisations/${org.id}`,
        `/api/v1/organisations/${org.id}/campaigns/${campaign.id}`,
        `/api/v1/organisations/${org.id}/conversations`,
        `/api/v1/organisations/${org.id}/campaigns/${campaign.id}/brief`,
        `/api/v1/organisations/${org.id}/campaigns/${campaign.id}/plan`,
        `/api/v1/organisations/${org.id}/campaigns/${campaign.id}/creative-sets`,
        `/api/v1/organisations/${org.id}/campaigns/${campaign.id}/published`,
        `/api/v1/organisations/${org.id}/campaigns/${campaign.id}/metrics`,
        insightsPath,
      ]) {
        const ownerRes = await clientPage.request.get(path);
        expect(ownerRes.status(), `Expected the owner to read ${path}`).toBe(200);
        const res = await secondClientPage.request.get(path);
        expect(res.status(), `Expected 404 for ${path}`).toBe(404);
      }
    } finally {
      await Promise.all([clientContext.close(), staffContext.close(), secondClientContext.close()]);
    }
  });
});
