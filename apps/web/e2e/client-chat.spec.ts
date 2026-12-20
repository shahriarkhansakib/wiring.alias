import type { ConversationDto, Organisation } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import {
  clientNav,
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
} from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

const log = (page: Page) => page.getByRole('log', { name: 'Conversation with Alias' });
const aiMessages = (page: Page) => log(page).locator('[data-author="ai"]');
const clientMessages = (page: Page) => log(page).locator('[data-author="client"]');
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message Alias' });
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send' });

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpFreshClient(page: Page, suffix = uniqueSuffix()): Promise<{ email: string }> {
  const email = `client-chat-${suffix}@e2e.alias.local`;
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: ORIGIN_HEADER,
    data: { name: `Chat Client ${suffix}`, email, password: E2E_PASSWORD },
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

const CANNED_REPLY = 'Thanks for your message! I have noted it';

test.describe('happy paths', () => {
  test('blank organisation shows EmptyState and starts a conversation through the real API', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Kanchan Bake ${suffix}`);

    await page.goto('/app/chat');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: org.name })).toBeVisible();
    await expect(page.getByText('No conversation yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start a conversation' })).toBeVisible();
    // Composer and quick prompts are hidden until a conversation exists.
    await expect(composer(page)).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Quick prompts' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Start a conversation' }).click();
    await expect(aiMessages(page)).toHaveCount(1);
    await expect(page.getByText('Alias AI is assisting this chat')).toBeVisible();
    await expect(composer(page)).toBeVisible();

    // Send a message and receive the deterministic server AI reply.
    await composer(page).fill('Can we add cookie boxes too?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(clientMessages(page).last()).toContainText('Can we add cookie boxes too?');
    await expect(aiMessages(page)).toHaveCount(2);
    await expect(aiMessages(page).last()).toContainText(CANNED_REPLY);
    await expect(composer(page)).toHaveValue('');

    // Reload confirms real PostgreSQL persistence.
    await page.reload();
    await expect(clientMessages(page)).toContainText(['Can we add cookie boxes too?']);
    await expect(aiMessages(page)).toHaveCount(2);
  });

  test('quick prompts send messages cleanly when AI is assisting', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Quick Prompt Org ${suffix}`);
    await startConversationViaApi(page, org.id);

    await page.goto('/app/chat');
    await expect(aiMessages(page)).toHaveCount(1);

    await page.getByRole('button', { name: 'How is my campaign doing?' }).click();
    await expect(clientMessages(page).last()).toContainText('How is my campaign doing?');
    await expect(aiMessages(page)).toHaveCount(2);
  });

  test('the return button goes back to the exact page the client opened Inbox from', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Return Path Org ${suffix}`);

    const campaignsUrl = `/app/campaigns?org=${org.id}`;
    await page.goto(campaignsUrl);
    await expect(pageHeading(page, 'Campaigns')).toBeVisible();
    await clientNav(page).getByRole('link', { name: 'Inbox' }).click();
    await expect(page).toHaveURL('/app/chat');
    const backToCampaign = page.getByRole('link', { name: 'Return to campaign' });
    await expect(backToCampaign).toHaveAttribute('href', campaignsUrl);
    await backToCampaign.click();
    await expect(page).toHaveURL(campaignsUrl);

    await clientNav(page).getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL('/app/settings');
    await clientNav(page).getByRole('link', { name: 'Inbox' }).click();
    await expect(page).toHaveURL('/app/chat');
    const backToSettings = page.getByRole('link', { name: 'Return to settings' });
    await expect(backToSettings).toHaveAttribute('href', '/app/settings');
    await backToSettings.click();
    await expect(page).toHaveURL('/app/settings');
  });
});

test.describe('edge cases', () => {
  test('Shift+Enter adds a line; Enter sends the message with its line break', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Multiline Org ${suffix}`);
    await startConversationViaApi(page, org.id);

    await page.goto('/app/chat');
    await composer(page).fill('First line');
    await composer(page).press('Shift+Enter');
    await composer(page).pressSequentially('Second line');
    await expect(composer(page)).toHaveValue('First line\nSecond line');
    await composer(page).press('Enter');
    await expect(clientMessages(page).last()).toContainText('First line\nSecond line');
  });

  test('reflects real staff takeover, silence of AI, and hand-back states from the backend', async ({
    page,
    context,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Handoff Org ${suffix}`);
    const conv = await startConversationViaApi(page, org.id);

    // Separate context with baseURL so staff cookies stay isolated from client cookies.
    const staffContext = await context.browser()?.newContext({ baseURL: 'http://localhost:3100' });
    expect(staffContext).toBeDefined();
    if (!staffContext) return;
    const staffPage = await staffContext.newPage();
    await signInViaApi(staffPage, 'tanvir');

    const takeOverRes = await staffPage.request.post(
      `http://localhost:3100/api/v1/organisations/${org.id}/conversations/${conv.id}/take-over`,
      { headers: ORIGIN_HEADER },
    );
    expect(takeOverRes.status()).toBe(200);

    const staffReplyRes = await staffPage.request.post(
      `http://localhost:3100/api/v1/organisations/${org.id}/conversations/${conv.id}/messages`,
      {
        headers: ORIGIN_HEADER,
        data: { text: 'Tanvir here, reviewing your brief now.', author: 'staff' },
      },
    );
    expect(staffReplyRes.status()).toBe(201);

    await page.goto('/app/chat');
    await expect(page.getByText('Staff answering').first()).toBeVisible();
    await expect(log(page).locator('[data-author="staff"]')).toContainText(
      'Tanvir here, reviewing your brief now.',
    );
    // System handoff notices stay hidden on the client side.
    await expect(log(page).locator('[data-author="system"]')).toHaveCount(0);

    const aiBefore = await aiMessages(page).count();
    await composer(page).fill('Thank you!');
    await composer(page).press('Enter');
    await expect(clientMessages(page).last()).toContainText('Thank you!');
    await expect(aiMessages(page)).toHaveCount(aiBefore);

    // Hand back to AI: reload reflects AI answering again.
    const handBackRes = await staffPage.request.post(
      `http://localhost:3100/api/v1/organisations/${org.id}/conversations/${conv.id}/hand-back`,
      { headers: ORIGIN_HEADER },
    );
    expect(handBackRes.status()).toBe(200);
    await staffContext.close();

    await page.reload();
    await expect(page.getByText('Alias AI is assisting this chat')).toBeVisible();
  });

  test('disables Send and avoids duplicate submissions while a message request is pending', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Pending Org ${suffix}`);
    const conv = await startConversationViaApi(page, org.id);

    await page.goto('/app/chat');
    await expect(aiMessages(page)).toHaveCount(1);

    let releaseRequest!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    let hitCount = 0;

    await page.route(
      `**/api/v1/organisations/${org.id}/conversations/${conv.id}/messages`,
      async (route) => {
        if (route.request().method() === 'POST') {
          hitCount += 1;
          await gate;
        }
        await route.continue();
      },
    );

    await composer(page).fill('Pending check message');
    const submitButton = page.locator('form button[type="submit"]');
    await submitButton.click();

    await expect(submitButton).toBeDisabled();
    await expect(submitButton).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('status').filter({ hasText: 'typing' })).toBeVisible();

    // Clicking while pending must not send a second request.
    await submitButton.click({ force: true });

    releaseRequest();
    await expect(clientMessages(page).last()).toContainText('Pending check message');
    expect(hitCount).toBe(1);
    await page.unroute(`**/api/v1/organisations/${org.id}/conversations/${conv.id}/messages`);
  });

  test('user with zero organisations sees a clean workspace-creation empty state', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);

    await page.goto('/app/chat');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(page.getByText('No workspace yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create workspace' })).toHaveAttribute(
      'href',
      '/app',
    );
    await expect(composer(page)).toHaveCount(0);
  });

  test('at 375px nothing scrolls sideways', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Mobile Org ${suffix}`);
    await startConversationViaApi(page, org.id);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app/chat');
    await expect(composer(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      const suffix = uniqueSuffix();
      await signUpFreshClient(page, suffix);
      const org = await createOrgViaApi(page, `Axe Org ${suffix}`);
      await startConversationViaApi(page, org.id);

      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/app/chat');
      await expect(composer(page)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('a message of only spaces cannot be sent', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Spaces Org ${suffix}`);
    await startConversationViaApi(page, org.id);

    await page.goto('/app/chat');
    await expect(aiMessages(page)).toHaveCount(1);
    const countBefore = await log(page).getByRole('listitem').count();

    await composer(page).fill('    ');
    await expect(sendButton(page)).toBeDisabled();
    await composer(page).press('Enter');
    await expect(log(page).getByRole('listitem')).toHaveCount(countBefore);
  });

  test('failed conversation load shows ErrorState with retry, and failed send preserves draft', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Error Org ${suffix}`);
    const conv = await startConversationViaApi(page, org.id);

    let failList = true;
    await page.route(`**/api/v1/organisations/${org.id}/conversations`, async (route) => {
      if (route.request().method() === 'GET' && failList) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/app/chat');
    await expect(page.getByText("We couldn't load your conversation.")).toBeVisible();
    failList = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(composer(page)).toBeVisible();

    await page.route(
      `**/api/v1/organisations/${org.id}/conversations/${conv.id}/messages`,
      async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Send failed' } }),
          });
          return;
        }
        await route.continue();
      },
    );

    await composer(page).fill('Draft preserved on failure');
    await sendButton(page).click();
    await expect(page.getByText("Your message wasn't sent. Please try again.")).toBeVisible();
    await expect(composer(page)).toHaveValue('Draft preserved on failure');
  });
});
