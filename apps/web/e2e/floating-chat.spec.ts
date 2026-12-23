import type { ConversationDto, Organisation } from '@alias/contracts';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import {
  clientNav,
  E2E_PASSWORD,
  horizontalOverflow,
  pageHeading,
  prepareDemo,
  WCAG_22_AA,
} from './support';

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

const openTrigger = (page: Page) => page.getByRole('button', { name: 'Open chat with Alias' });
const chatDialog = (page: Page) => page.getByRole('dialog', { name: 'Chat with Alias' });

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpFreshClient(page: Page, suffix = uniqueSuffix()): Promise<{ email: string }> {
  const email = `floating-chat-${suffix}@e2e.alias.local`;
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: ORIGIN_HEADER,
    data: { name: `Float Client ${suffix}`, email, password: E2E_PASSWORD },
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
  test('opens the mini chat, starts a conversation without duplicates, sends a message, and syncs with /app/chat', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Floating Org ${suffix}`);

    await page.goto(`/app/campaigns?org=${org.id}`);
    await openTrigger(page).click();
    const dialog = chatDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Open full chat' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Move to the/ })).toHaveCount(0);

    // Blank org has EmptyState and hides composer until started.
    await expect(dialog.getByText('No conversation yet')).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Message Alias' })).toHaveCount(0);

    // Start conversation from FloatingChat and close/reopen to verify no duplicate conversation.
    await dialog.getByRole('button', { name: 'Start a conversation' }).click();
    await expect(dialog.getByRole('log')).toContainText('Tell me what you want to promote');

    await dialog.getByRole('button', { name: 'Close chat' }).click();
    await openTrigger(page).click();
    await expect(chatDialog(page).getByRole('textbox', { name: 'Message Alias' })).toBeVisible();

    const composer = chatDialog(page).getByRole('textbox', { name: 'Message Alias' });
    await composer.fill('Can we check the Eid timing?');
    await chatDialog(page).getByRole('button', { name: 'Send' }).click();

    await expect(chatDialog(page).getByText('Can we check the Eid timing?')).toBeVisible();
    await expect(chatDialog(page).getByRole('log')).toContainText('Thanks for your message!');

    // Syncs to /app/chat via the real backend database.
    await clientNav(page).getByRole('link', { name: 'Inbox' }).click();
    await expect(page).toHaveURL('/app/chat');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(page.getByText('Can we check the Eid timing?')).toBeVisible();

    const listRes = await page.request.get(`/api/v1/organisations/${org.id}/conversations`);
    const listBody = (await listRes.json()) as { items: ConversationDto[] };
    expect(listBody.items).toHaveLength(1);
  });

  test('Close button closes the mini chat, hides launcher while open, and returns focus to the trigger', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    await page.goto('/app');

    await openTrigger(page).click();
    await expect(chatDialog(page)).toBeVisible();
    await expect(openTrigger(page)).toHaveCount(0);

    // Zero-organisation client sees clean guidance instead of crashing.
    await expect(chatDialog(page).getByText('No workspace yet')).toBeVisible();

    await chatDialog(page).getByRole('button', { name: 'Close chat' }).click();
    await expect(chatDialog(page)).toHaveCount(0);
    await expect(openTrigger(page)).toBeFocused();
  });
});

test.describe('edge cases', () => {
  test('button is hidden on /app/chat and absent on /admin and /', async ({ page, context }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app/chat');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(openTrigger(page)).toHaveCount(0);

    await page.goto('/');
    await expect(openTrigger(page)).toHaveCount(0);

    const staffPage = await context.newPage();
    await prepareDemo(staffPage, 'tanvir');
    await staffPage.goto('/admin');
    await expect(pageHeading(staffPage, 'Dashboard')).toBeVisible();
    await expect(openTrigger(staffPage)).toHaveCount(0);

    await staffPage.goto('/admin/inbox');
    await expect(pageHeading(staffPage, 'Inbox')).toBeVisible();
    await expect(openTrigger(staffPage)).toHaveCount(0);
  });

  test('dragging moves the button, does not open the panel, and persists after reload', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');

    const trigger = openTrigger(page);
    const before = await trigger.boundingBox();
    expect(before).not.toBeNull();
    if (!before) return;

    const startX = before.x + before.width / 2;
    const startY = before.y + before.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(80, 120, { steps: 10 });
    await page.mouse.up();

    await expect(chatDialog(page)).toHaveCount(0);

    const after = await trigger.boundingBox();
    expect(after).not.toBeNull();
    if (after) {
      expect(after.x).toBeLessThan(200);
      expect(after.y).toBeLessThan(250);
    }

    await page.reload();
    await expect(trigger).toBeVisible();
    const afterReload = await trigger.boundingBox();
    expect(afterReload).not.toBeNull();
    if (afterReload) {
      expect(afterReload.x).toBeLessThan(200);
      expect(afterReload.y).toBeLessThan(250);
      expect(afterReload.x).toBeGreaterThanOrEqual(16);
      expect(afterReload.y).toBeGreaterThanOrEqual(16);
    }
  });

  test('Escape inside the composer closes the panel and returns focus to the button', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Escape Org ${suffix}`);
    await startConversationViaApi(page, org.id);

    await page.goto('/app');
    await openTrigger(page).click();
    const composer = chatDialog(page).getByRole('textbox', { name: 'Message Alias' });
    await composer.click();
    await page.keyboard.press('Escape');

    await expect(chatDialog(page)).toHaveCount(0);
    await expect(openTrigger(page)).toBeFocused();
  });

  test('at 375px the open panel fits the screen with no horizontal overflow', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Mobile Float Org ${suffix}`);
    await startConversationViaApi(page, org.id);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app');

    await openTrigger(page).click();
    await expect(chatDialog(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on an open floating chat in ${theme}`, async ({
      page,
    }) => {
      const suffix = uniqueSuffix();
      await signUpFreshClient(page, suffix);
      const org = await createOrgViaApi(page, `Axe Float Org ${suffix}`);
      await startConversationViaApi(page, org.id);

      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/app');
      await openTrigger(page).click();
      await expect(chatDialog(page)).toBeVisible();
      await expect(chatDialog(page).getByRole('log').getByRole('listitem').first()).toBeVisible();

      const scan = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(scan.violations).toEqual([]);
    });
  }
});

test.describe('error cases', () => {
  test('the trigger and panel never render for a signed-out visitor', async ({ page }) => {
    await page.goto('/app/campaigns');
    await expect(page).toHaveURL('/sign-in');
    await expect(openTrigger(page)).toHaveCount(0);
  });

  test('blocked localStorage still renders the button at the default position and allows dragging', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('storage blocked');
        },
      });
    });
    await page.goto('/app');

    const trigger = openTrigger(page);
    await expect(trigger).toBeVisible();
    const before = await trigger.boundingBox();
    expect(before).not.toBeNull();
    if (!before) return;

    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.mouse.move(100, 140, { steps: 8 });
    await page.mouse.up();

    const after = await trigger.boundingBox();
    expect(after).not.toBeNull();
    if (after) expect(after.x).toBeLessThan(200);
  });
});
