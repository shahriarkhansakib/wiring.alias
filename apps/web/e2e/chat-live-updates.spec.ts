import type { ConversationDto, Organisation } from '@alias/contracts';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD, signInViaApi } from './support';

// New chat messages appear without a reload (#215). The client and staff use separate browser
// contexts against the real API. No test may reload or navigate after its chat is open.

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

const clientLog = (page: Page) => page.getByRole('log', { name: 'Conversation with Alias' });
const staffLog = (page: Page) => page.getByRole('log');
const staffRow = (page: Page, orgName: string) =>
  page
    .getByRole('navigation', { name: 'Conversations' })
    .getByRole('link', { name: new RegExp(orgName) });

type Chat = { client: Page; staff: Page; orgName: string; url: string };

/** A client with one conversation and a signed-in staff member, each in their own browser. */
async function withChat(browser: Browser, run: (chat: Chat) => Promise<void>) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const orgName = `Live Chat ${suffix}`;
  const clientContext = await browser.newContext();
  const staffContext = await browser.newContext();
  try {
    const client = await clientContext.newPage();
    const staff = await staffContext.newPage();
    const signUp = await client.request.post('/api/auth/sign-up/email', {
      headers: ORIGIN_HEADER,
      data: {
        name: `Client ${suffix}`,
        email: `live-chat-${suffix}@e2e.alias.local`,
        password: E2E_PASSWORD,
      },
    });
    expect(signUp.ok()).toBe(true);
    const { organisation } = (await (
      await client.request.post('/api/v1/organisations', {
        headers: ORIGIN_HEADER,
        data: { name: orgName },
      })
    ).json()) as { organisation: Organisation };
    const { conversation } = (await (
      await client.request.post(`/api/v1/organisations/${organisation.id}/conversations`, {
        headers: ORIGIN_HEADER,
        data: { channel: 'website' },
      })
    ).json()) as { conversation: ConversationDto };
    await signInViaApi(staff, 'tanvir');
    await run({
      client,
      staff,
      orgName,
      url: `/api/v1/organisations/${organisation.id}/conversations/${conversation.id}`,
    });
  } finally {
    await clientContext.close();
    await staffContext.close();
  }
}

async function post(page: Page, url: string, data?: { text: string; author: 'client' | 'staff' }) {
  const response = await page.request.post(url, { headers: ORIGIN_HEADER, data });
  expect(response.ok(), `${url} answered ${response.status()}`).toBe(true);
}

async function openStaffChat(staff: Page, orgName: string) {
  await staff.goto('/admin/inbox');
  await staffRow(staff, orgName).click();
  await expect(staff.getByRole('heading', { level: 2, name: orgName })).toBeVisible();
  await expect(staffLog(staff)).toBeVisible();
}

test.describe('happy paths', () => {
  test('a client and staff see each other write, take over and hand back', async ({ browser }) => {
    await withChat(browser, async ({ client, staff, orgName }) => {
      await client.goto('/app/chat');
      await expect(client.getByText('Alias AI is assisting this chat')).toBeVisible();
      await openStaffChat(staff, orgName);

      await client.getByRole('textbox', { name: 'Message Alias' }).fill('Do you make Eid boxes?');
      await client.getByRole('button', { name: 'Send' }).click();
      await expect(staffLog(staff).getByText('Do you make Eid boxes?')).toBeVisible();

      await staff.getByRole('switch').click();
      await expect(client.getByText('Staff answering').first()).toBeVisible();

      await staff.getByRole('textbox', { name: /^Reply to / }).fill('Yes, from 20 boxes.');
      await staff.getByRole('button', { name: 'Send' }).click();
      await expect(clientLog(client).getByText('Yes, from 20 boxes.')).toBeVisible();

      await staff.getByRole('switch').click();
      await expect(client.getByText('Alias AI is assisting this chat')).toBeVisible();
    });
  });

  test('the staff list shows a new conversation and marks a new message unread', async ({
    browser,
  }) => {
    await withChat(browser, async ({ client, staff, orgName, url }) => {
      await staff.goto('/admin/inbox');
      await staffRow(staff, orgName).click();
      await expect(staffRow(staff, orgName).getByText('Unread')).toHaveCount(0);

      // Another client starts their first conversation while the list is open.
      await withChat(browser, async (other) => {
        await expect(staffRow(staff, other.orgName)).toBeVisible();
        await staffRow(staff, other.orgName).click();
        await expect(staff.getByRole('heading', { level: 2, name: other.orgName })).toBeVisible();

        await post(client, `${url}/messages`, { text: 'Are you there?', author: 'client' });
        await expect(staffRow(staff, orgName).getByText('Unread')).toHaveCount(1);
      });
    });
  });

  test('the small chat window shows a staff reply', async ({ browser }) => {
    await withChat(browser, async ({ client, staff, url }) => {
      await client.goto('/app');
      await client.getByRole('button', { name: 'Open chat' }).click();
      await expect(clientLog(client)).toBeVisible();

      await post(staff, `${url}/take-over`);
      await post(staff, `${url}/messages`, { text: 'Hello from Tanvir.', author: 'staff' });
      await expect(clientLog(client).getByText('Hello from Tanvir.')).toBeVisible();
    });
  });
});

test.describe('edge cases', () => {
  test('a half-written reply stays, and a message that crossed it is not lost', async ({
    browser,
  }) => {
    await withChat(browser, async ({ client, staff, orgName, url }) => {
      await post(staff, `${url}/take-over`);
      await openStaffChat(staff, orgName);
      const reply = staff.getByRole('textbox', { name: /^Reply to / });
      await reply.fill('Half-written');

      await post(client, `${url}/messages`, { text: 'First question', author: 'client' });
      await expect(staffLog(staff).getByText('First question')).toBeVisible();
      await expect(reply).toHaveValue('Half-written');

      // Staff send before the client's second message has reached their screen.
      await post(client, `${url}/messages`, { text: 'Second question', author: 'client' });
      await staff.getByRole('button', { name: 'Send' }).click();
      await expect(staffLog(staff).getByText('Second question')).toBeVisible();
      await expect(staffLog(staff).getByRole('listitem').last()).toContainText('Half-written');
      await expect(staffLog(staff).getByText('Half-written')).toHaveCount(1);
    });
  });
});

test.describe('error cases', () => {
  test('a failed refresh keeps the chat on screen and the next one catches up', async ({
    browser,
  }) => {
    await withChat(browser, async ({ client, staff, url }) => {
      await client.goto('/app/chat');
      await expect(clientLog(client).getByRole('listitem')).toHaveCount(1);

      let failed = 0;
      await client.route('**/api/v1/organisations/*/conversations', async (route) => {
        failed += 1;
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
      });
      await post(staff, `${url}/take-over`);
      await post(staff, `${url}/messages`, { text: 'Back online.', author: 'staff' });
      await expect.poll(() => failed).toBeGreaterThan(0);
      await expect(clientLog(client).getByRole('listitem')).toHaveCount(1);

      await client.unroute('**/api/v1/organisations/*/conversations');
      await expect(clientLog(client).getByText('Back online.')).toBeVisible();
    });
  });
});
