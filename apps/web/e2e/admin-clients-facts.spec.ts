import type { ConversationDto, Organisation } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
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

async function signUpFreshClient(page: Page, suffix = uniqueSuffix()): Promise<{ email: string }> {
  const email = `client-facts-${suffix}@e2e.alias.local`;
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: ORIGIN_HEADER,
    data: { name: `Facts Client ${suffix}`, email, password: E2E_PASSWORD },
  });
  expect(res.ok()).toBe(true);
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

async function startConversationViaApi(
  page: Page,
  organisationId: string,
): Promise<ConversationDto> {
  const res = await page.request.post(`/api/v1/organisations/${organisationId}/conversations`, {
    headers: ORIGIN_HEADER,
    data: { channel: 'website' },
  });
  expect(res.status()).toBe(201);
  const { conversation } = (await res.json()) as { conversation: ConversationDto };
  return conversation;
}

test.describe('happy paths', () => {
  test('Client facts tab loads real empty and updated 45-field facts and links Ask in chat', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Padma Craft ${suffix}`);
    const conversation = await startConversationViaApi(page, org.id);

    await signInViaApi(page, 'tanvir');
    await page.goto(`/admin/clients/${org.id}`);
    await expect(pageHeading(page, org.name)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open conversation' })).toHaveAttribute(
      'href',
      `/admin/inbox?conversation=${conversation.id}`,
    );

    await page.getByRole('tab', { name: 'Client facts' }).click();
    const factsPanel = page.getByRole('tabpanel', { name: 'Client facts' });
    await expect(factsPanel.getByText('0 of 45 provided')).toBeVisible();
    await expect(factsPanel.getByText('45 facts missing')).toBeVisible();
    await expect(factsPanel.getByRole('link', { name: 'Ask in chat' })).toHaveAttribute(
      'href',
      `/admin/inbox?conversation=${conversation.id}`,
    );

    // Patch structured ClientFacts via the real API, reload, and verify 45-field sync.
    const patchRes = await page.request.patch(`/api/v1/organisations/${org.id}/client-facts`, {
      headers: ORIGIN_HEADER,
      data: {
        website: 'https://padmacraft.example',
        brandColors: ['Terracotta', 'Cream'],
        totalBudget: 2_500_000,
      },
    });
    expect(patchRes.ok()).toBe(true);

    await page.reload();
    await page.getByRole('tab', { name: 'Client facts' }).click();
    await expect(factsPanel.getByText('3 of 45 provided')).toBeVisible();
    await expect(factsPanel.getByText('42 facts missing')).toBeVisible();
    await expect(factsPanel.getByText('https://padmacraft.example')).toBeVisible();
    await expect(factsPanel.getByText('Terracotta')).toBeVisible();
    await expect(factsPanel.getByText('Cream')).toBeVisible();
    await expect(factsPanel.getByText('৳25,000.00')).toBeVisible();
  });

  test('Knowledge base tab supports create, edit, delete, reload persistence, and org isolation', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const orgA = await createOrgViaApi(page, `Sylhet Tea ${suffix}`);
    const orgB = await createOrgViaApi(page, `Chittagong Honey ${suffix}`);

    await signInViaApi(page, 'nusrat');
    await page.goto(`/admin/clients/${orgA.id}`);
    await page.getByRole('tab', { name: 'Knowledge base' }).click();

    const knowledgePanel = page.getByRole('tabpanel', { name: 'Knowledge base' });
    await expect(knowledgePanel.getByText('Nothing learned yet')).toBeVisible();
    await expect(knowledgePanel.getByText('0 facts saved')).toBeVisible();

    // Create a knowledge fact.
    await knowledgePanel
      .getByRole('textbox', { name: 'Add a business fact' })
      .fill('Open 9 am to 8 pm across Sylhet branches.');
    await knowledgePanel.getByRole('button', { name: 'Add fact' }).click();
    await expect(
      knowledgePanel.getByText('Open 9 am to 8 pm across Sylhet branches.'),
    ).toBeVisible();
    await expect(knowledgePanel.getByText('1 fact saved')).toBeVisible();
    await expect(knowledgePanel.getByText('From the chat')).toBeVisible();

    // Reload confirms persistence in PostgreSQL.
    await page.reload();
    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    await expect(
      knowledgePanel.getByText('Open 9 am to 8 pm across Sylhet branches.'),
    ).toBeVisible();
    await expect(knowledgePanel.getByText('1 fact saved')).toBeVisible();

    // Edit inline and cancel leaves the saved statement untouched.
    await knowledgePanel.getByRole('button', { name: 'Edit fact' }).click();
    const editInput = knowledgePanel.getByRole('textbox', { name: 'Edit business fact' });
    await expect(editInput).toBeFocused();
    await editInput.fill('Temporary text');
    await knowledgePanel.getByRole('button', { name: 'Cancel' }).click();
    await expect(
      knowledgePanel.getByText('Open 9 am to 8 pm across Sylhet branches.'),
    ).toBeVisible();

    // Save real edit.
    await knowledgePanel.getByRole('button', { name: 'Edit fact' }).click();
    await knowledgePanel
      .getByRole('textbox', { name: 'Edit business fact' })
      .fill('Open 10 am to 9 pm with express delivery.');
    await knowledgePanel.getByRole('button', { name: 'Save' }).click();
    await expect(
      knowledgePanel.getByText('Open 10 am to 9 pm with express delivery.'),
    ).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    await expect(
      knowledgePanel.getByText('Open 10 am to 9 pm with express delivery.'),
    ).toBeVisible();

    // Strict organisation scoping: orgB must not show orgA's fact.
    await page.goto(`/admin/clients/${orgB.id}`);
    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    await expect(knowledgePanel.getByText('Nothing learned yet')).toBeVisible();
    await expect(knowledgePanel.getByText('Open 10 am to 9 pm with express delivery.')).toHaveCount(
      0,
    );

    // Return to orgA and delete the fact.
    await page.goto(`/admin/clients/${orgA.id}`);
    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    await knowledgePanel.getByRole('button', { name: 'Delete fact' }).click();
    await expect(knowledgePanel.getByText('Nothing learned yet')).toBeVisible();
    await expect(knowledgePanel.getByText('0 facts saved')).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    await expect(knowledgePanel.getByText('Nothing learned yet')).toBeVisible();
  });
});

test.describe('edge and error cases', () => {
  test('Knowledge base validates blank input and prevents duplicate rapid submissions', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Dhaka Weavers ${suffix}`);

    await signInViaApi(page, 'tanvir');
    await page.goto(`/admin/clients/${org.id}`);
    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    const knowledgePanel = page.getByRole('tabpanel', { name: 'Knowledge base' });

    // Blank submission shows inline alert without hitting the API.
    let postCount = 0;
    await page.route(`**/api/v1/organisations/${org.id}/knowledge-facts`, async (route) => {
      if (route.request().method() === 'POST') {
        postCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      await route.continue();
    });

    await knowledgePanel.getByRole('button', { name: 'Add fact' }).click();
    await expect(knowledgePanel.getByRole('alert')).toHaveText('Enter a fact before saving.');
    expect(postCount).toBe(0);

    // Rapid double submission issues a single POST.
    const input = knowledgePanel.getByRole('textbox', { name: 'Add a business fact' });
    await input.fill('Ships across all 64 districts.');
    await input.press('Enter');
    await input.press('Enter');
    await expect(knowledgePanel.getByText('Ships across all 64 districts.')).toBeVisible();
    expect(postCount).toBe(1);
  });

  test('Client facts and Knowledge base handle 500 errors with Retry and preserve 375px layout', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Rajshahi Silk ${suffix}`);

    await signInViaApi(page, 'nusrat');

    let failClientFacts = true;
    await page.route(`**/api/v1/organisations/${org.id}/client-facts`, async (route) => {
      if (failClientFacts) {
        failClientFacts = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Facts failed' } }),
        });
        return;
      }
      await route.continue();
    });

    let failKnowledge = true;
    await page.route(`**/api/v1/organisations/${org.id}/knowledge-facts*`, async (route) => {
      if (failKnowledge) {
        failKnowledge = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Knowledge failed' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/admin/clients/${org.id}`);

    await page.getByRole('tab', { name: 'Client facts' }).click();
    const factsPanel = page.getByRole('tabpanel', { name: 'Client facts' });
    await expect(factsPanel.getByRole('alert')).toBeVisible();
    await factsPanel.getByRole('button', { name: 'Try again' }).click();
    await expect(factsPanel.getByText('0 of 45 provided')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole('tab', { name: 'Knowledge base' }).click();
    const knowledgePanel = page.getByRole('tabpanel', { name: 'Knowledge base' });
    await expect(knowledgePanel.getByRole('alert')).toBeVisible();
    await knowledgePanel.getByRole('button', { name: 'Try again' }).click();
    await expect(knowledgePanel.getByText('Nothing learned yet')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('non-staff clients cannot read or patch staff-only ClientFacts or foreign KnowledgeFacts', async ({
    page,
  }) => {
    const suffixA = uniqueSuffix();
    await signUpFreshClient(page, suffixA);
    const orgA = await createOrgViaApi(page, `Org A ${suffixA}`);

    const getFacts = await page.request.get(`/api/v1/organisations/${orgA.id}/client-facts`);
    expect(getFacts.status()).toBe(403);

    const patchFacts = await page.request.patch(`/api/v1/organisations/${orgA.id}/client-facts`, {
      headers: ORIGIN_HEADER,
      data: { website: 'https://blocked.example' },
    });
    expect(patchFacts.status()).toBe(403);

    // Client B cannot read or mutate Client A's KnowledgeFacts (404 hides non-member orgs).
    const suffixB = uniqueSuffix();
    await signUpFreshClient(page, suffixB);
    const crossList = await page.request.get(`/api/v1/organisations/${orgA.id}/knowledge-facts`);
    expect(crossList.status()).toBe(404);

    const crossCreate = await page.request.post(
      `/api/v1/organisations/${orgA.id}/knowledge-facts`,
      {
        headers: ORIGIN_HEADER,
        data: { statement: 'Cross-tenant leak attempt', source: 'chat' },
      },
    );
    expect(crossCreate.status()).toBe(404);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on Client facts and Knowledge base in ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const suffix = uniqueSuffix();
      await signUpFreshClient(page, suffix);
      const org = await createOrgViaApi(page, `Axe Facts ${suffix}`);

      await signInViaApi(page, 'nusrat');
      await page.goto(`/admin/clients/${org.id}`);

      await page.getByRole('tab', { name: 'Client facts' }).click();
      await expect(page.getByText('0 of 45 provided')).toBeVisible();
      await expectNoAxeViolations(page);

      await page.getByRole('tab', { name: 'Knowledge base' }).click();
      await expect(page.getByText('Nothing learned yet')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});
