import { expect, type Page, test } from '@playwright/test';
import { applySendMessage, applyTakeOverConversation } from '@/lib/data/conversations';
import { applySignIn, applySignOut } from '@/lib/data/session';
import {
  clientNav,
  DEMO_STORAGE_KEY,
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  seedCheckpoint,
} from './support';

// The client's conversation (`/app/chat`, skeleton B1): send a message, the AI's canned reply while
// it handles the conversation, and silence (with staff messages) once staff have taken over.

const log = (page: Page) => page.getByRole('log', { name: 'Conversation with Alias' });
const aiMessages = (page: Page) => log(page).locator('[data-author="ai"]');
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message Alias' });
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send' });

/** Opens /app/chat and waits until the conversation has rendered, so counts are real. */
async function openChat(page: Page) {
  await page.goto('/app/chat');
  await expect(log(page).getByRole('listitem').first()).toBeVisible();
}

const CANNED_REPLY = 'Thanks for your message! I have noted it';

test.describe('happy paths', () => {
  test('Farzana sends a message and the AI answers with its canned reply', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await openChat(page);
    const before = await aiMessages(page).count();
    expect(before).toBeGreaterThan(0);

    await composer(page).fill('Can we add cookie boxes too?');
    await sendButton(page).click();
    await expect(log(page).getByText('Can we add cookie boxes too?')).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(before + 1);
    await expect(aiMessages(page).last()).toContainText(CANNED_REPLY);
    await expect(composer(page)).toHaveValue('');
  });

  test('the return button goes back to the exact page the client opened Inbox from', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });

    // Coming from a specific campaign stage preserves query parameters.
    const briefUrl = `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=brief`;
    await page.goto(briefUrl);
    await clientNav(page).getByRole('link', { name: 'Inbox' }).click();
    await expect(page).toHaveURL('/app/chat');
    const backToCampaign = page.getByRole('link', { name: 'Return to campaign' });
    await expect(backToCampaign).toHaveAttribute('href', briefUrl);
    await backToCampaign.click();
    await expect(page).toHaveURL(briefUrl);

    // Coming from Settings returns to Settings.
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
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await page.goto('/app/chat');
    await composer(page).fill('First line');
    await composer(page).press('Shift+Enter');
    await composer(page).pressSequentially('Second line');
    await expect(composer(page)).toHaveValue('First line\nSecond line');
    await composer(page).press('Enter');
    await expect(log(page).locator('[data-author="client"]').last()).toContainText(
      'First line\nSecond line',
    );
  });

  test('a staff message from another tab appears live, and the AI stays silent after the takeover', async ({
    page,
    context,
  }) => {
    const checkpoint = await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await openChat(page);
    const aiBefore = await aiMessages(page).count();

    // What Tanvir's inbox would do (skeleton C), through the data layer's own transitions.
    const conversation = checkpoint.conversations.find(
      (c) => c.organisationId === ORGANISATIONS.kanchanBakeHouse,
    );
    if (!conversation) throw new Error('expected the story conversation');
    let state = applySignIn(checkpoint, { email: 'tanvir@alias.example' });
    state = applyTakeOverConversation(state, { conversationId: conversation.id });
    state = applySendMessage(state, {
      conversationId: conversation.id,
      text: 'Hi Farzana, Tanvir here. I am checking your brief now.',
    });
    const staffTab = await context.newPage();
    await staffTab.goto('/sign-in');
    await staffTab.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: DEMO_STORAGE_KEY,
      value: JSON.stringify(applySignOut(state)),
    });

    const staffMessage = log(page).locator('[data-author="staff"]');
    await expect(staffMessage).toContainText('Tanvir Hasan');
    await expect(staffMessage).toContainText('I am checking your brief now.');
    // System handoff/takeover notices stay hidden on the client side.
    await expect(log(page).locator('[data-author="system"]')).toHaveCount(0);

    await composer(page).fill('Thank you!');
    await composer(page).press('Enter');
    await expect(log(page).getByText('Thank you!', { exact: true })).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(aiBefore);
  });

  test('Kanchan Catering’s conversation waits for staff: no AI reply', async ({ page }) => {
    await seedCheckpoint(page, 'start', {
      persona: 'farzana',
      organisationId: ORGANISATIONS.kanchanCatering,
    });
    await openChat(page);
    const before = await aiMessages(page).count();
    await composer(page).fill('Any news about the wedding menu?');
    await composer(page).press('Enter');
    await expect(log(page).getByText('Any news about the wedding menu?')).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(before);
  });

  test('an organisation with no conversation yet shows the empty state and no composer', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'farzana' });
    await page.goto('/app/chat');
    await expect(page.getByText('Your conversation with Alias will appear here')).toBeVisible();
    await expect(composer(page)).toHaveCount(0);
  });

  test('at 375px nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await page.goto('/app/chat');
    await expect(composer(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
      await page.goto('/app/chat');
      await expect(composer(page)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('a message of only spaces cannot be sent', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await openChat(page);
    const messages = await log(page).getByRole('listitem').count();
    await composer(page).fill('    ');
    await expect(sendButton(page)).toBeDisabled();
    await composer(page).press('Enter');
    await expect(log(page).getByRole('listitem')).toHaveCount(messages);
  });
});
