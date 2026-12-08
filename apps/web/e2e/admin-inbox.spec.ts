import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import {
  expectNoAxeViolations,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  seedDemo,
} from './support';

// The operator inbox (`/admin/inbox`, skeleton C): the list, take over and hand back with the
// Switch (each adds a `system` message), and staff replies reaching the client in another tab.

const conversationList = (page: Page) => page.getByRole('navigation', { name: 'Conversations' });
const takeoverSwitch = (page: Page) => page.getByRole('switch');
const staffLog = (page: Page) => page.getByRole('log');
const replyBox = (page: Page) => page.getByRole('textbox', { name: /^Reply to / });

/** The client's side of a chat (`/chat` for the visitor, `/app/chat` for Farzana). */
const clientLog = (page: Page) => page.getByRole('log', { name: 'Conversation with Alias' });

const TOOK_OVER = 'Tanvir Hasan from Alias took over the conversation';
const HANDED_BACK = 'Tanvir Hasan handed the conversation back to the AI';

async function openInbox(page: Page, conversationName: string) {
  await page.goto('/admin/inbox');
  await conversationList(page)
    .getByRole('link', { name: new RegExp(conversationName) })
    .click();
  await expect(page.getByRole('heading', { level: 2, name: conversationName })).toBeVisible();
}

test.describe('happy paths', () => {
  test('from intake_in_progress: take over, reply, hand back; the visitor sees each step', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
    await openInbox(page, 'New visitor');
    await expect(takeoverSwitch(page)).not.toBeChecked();
    await expect(page.getByText('AI is answering')).toBeVisible();
    await expect(replyBox(page)).toBeDisabled();

    // Take over: a system message, and the composer opens.
    await takeoverSwitch(page).click();
    await expect(takeoverSwitch(page)).toBeChecked();
    await expect(page.getByText('You are answering')).toBeVisible();
    await expect(staffLog(page).getByText(TOOK_OVER)).toBeVisible();
    await replyBox(page).fill('Hi, Tanvir from Alias here. Happy to help with your cakes.');
    await replyBox(page).press('Enter');
    await expect(staffLog(page).locator('[data-author="staff"]')).toContainText('Happy to help');

    // The visitor's tab (the same browser, its own session: signed out) shows the staff reply
    // without internal takeover/handoff notices.
    const visitor = await context.newPage();
    await prepareDemo(visitor);
    await visitor.goto('/chat');
    await expect(clientLog(visitor).locator('[data-author="staff"]')).toContainText(
      'Happy to help',
    );
    await expect(clientLog(visitor).locator('[data-author="system"]')).toHaveCount(0);

    // Hand back: the AI answers the visitor again.
    await takeoverSwitch(page).click();
    await expect(takeoverSwitch(page)).not.toBeChecked();
    await expect(staffLog(page).getByText(HANDED_BACK)).toBeVisible();
    await expect(replyBox(page)).toBeDisabled();
    await expect(clientLog(visitor).locator('[data-author="system"]')).toHaveCount(0);
    const aiBefore = await clientLog(visitor).locator('[data-author="ai"]').count();
    await visitor.getByRole('textbox', { name: 'Message Alias' }).fill('Dhanmondi and Lalmatia');
    await visitor.getByRole('textbox', { name: 'Message Alias' }).press('Enter');
    await expect(clientLog(visitor).locator('[data-author="ai"]')).toHaveCount(aiBefore + 1);
  });

  test("Farzana's /app/chat shows the takeover and Tanvir's reply live", async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    // The staff tab loads first: it seeds the demo both tabs share.
    await openInbox(page, 'Kanchan Bake House');
    const farzana = await context.newPage();
    await prepareDemo(farzana, 'farzana');
    await farzana.goto('/app/chat');
    await expect(clientLog(farzana).getByRole('listitem').first()).toBeVisible();

    await takeoverSwitch(page).click();
    await expect(staffLog(page).getByText(TOOK_OVER)).toBeVisible();
    await replyBox(page).fill('Your brief is with me now, Farzana.');
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(clientLog(farzana).locator('[data-author="staff"]')).toContainText(
      'Your brief is with me now',
    );
    await expect(clientLog(farzana).locator('[data-author="system"]')).toHaveCount(0);
  });

  test('the side panel links to the client and the draft brief', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Bake House');
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await expect(panel.getByText('Staff review')).toBeVisible();
    await panel.getByRole('link', { name: 'Open brief v1' }).click();
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('waiting for staff comes first, each conversation shows its state', async ({ page }) => {
    await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
    await page.goto('/admin/inbox');
    const links = conversationList(page).getByRole('link');
    await expect(links).toHaveCount(2);
    await expect(links.first()).toContainText('Kanchan Catering');
    await expect(links.first()).toContainText('Waiting for staff');
    await expect(links.first()).toHaveAttribute('aria-current', 'true');
    await expect(links.nth(1)).toContainText('New visitor');
    await expect(links.nth(1)).toContainText('AI answering');
    await expect(page.getByText('Waiting for you to answer')).toBeVisible();
  });

  test('an unknown ?conversation= falls back to the first conversation', async ({ page }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/inbox?conversation=no-such-conversation');
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();
  });

  test('a conversation another staff member answers: their name, and my composer stays closed', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'nusrat' });
    await openInbox(page, 'Kanchan Bake House');
    await takeoverSwitch(page).click();
    await expect(page.getByText('You are answering')).toBeVisible();

    const tanvir = await context.newPage();
    await prepareDemo(tanvir, 'tanvir');
    await openInbox(tanvir, 'Kanchan Bake House');
    await expect(takeoverSwitch(tanvir)).toHaveAccessibleName('Nusrat Jahan is answering');
    await expect(takeoverSwitch(tanvir)).toBeChecked();
    await expect(replyBox(tanvir)).toBeDisabled();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
      await openInbox(page, 'Kanchan Bake House');
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test("as Tanvir, Shapla Weaves' conversation is never listed or opened (D2)", async ({
    page,
  }) => {
    // Shapla Weaves has no conversation in the fixtures: give it one waiting for staff.
    const state = buildCheckpoint('start');
    await seedDemo(
      page,
      {
        ...state,
        conversations: [
          ...state.conversations,
          {
            id: 'conversation-shapla-e2e',
            organisationId: 'org-shapla-weaves',
            runId: null,
            state: 'waiting_for_staff',
            assignedStaffId: null,
          },
        ],
      },
      'tanvir',
    );
    await page.goto('/admin/inbox?conversation=conversation-shapla-e2e');
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(page.getByText('Shapla Weaves')).toHaveCount(0);
  });

  test('no conversations at all: the empty state', async ({ page }) => {
    // At start only Kanchan Catering has a conversation; without it the inbox is empty.
    const state = buildCheckpoint('start');
    await seedDemo(page, { ...state, conversations: [], messages: [] }, 'tanvir');
    await page.goto('/admin/inbox');
    await expect(page.getByText('No conversations yet')).toBeVisible();
  });
});
