import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import { applyTakeOverConversation } from '@/lib/data/conversations';
import { applySignIn, applySignOut } from '@/lib/data/session';
import {
  DEMO_STORAGE_KEY,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  seedCheckpoint,
  seedDemo,
} from './support';

// The free intake chat (`/chat`, skeleton B1). The whole path to `/app/chat` is the journey test
// (journey.spec.ts); these cover each state of the page.

const log = (page: Page) => page.getByRole('log', { name: 'Conversation with Alias' });
const aiMessages = (page: Page) => log(page).locator('[data-author="ai"]');
const quickReply = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Suggested answers' }).getByRole('button', { name });
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message Alias' });
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Your email' });

/** Answers the questions still open with these quick replies, waiting for each next question. */
async function answer(page: Page, replies: string[]) {
  for (const reply of replies) {
    // The button shows only once the question is on screen, so the count below is real.
    await expect(quickReply(page, reply)).toBeVisible();
    const asked = await aiMessages(page).count();
    await quickReply(page, reply).click();
    await expect(aiMessages(page)).toHaveCount(asked + 1);
  }
}

test.describe('happy paths', () => {
  test('a visitor answers with quick replies until the email step, with its privacy note', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start');
    await page.goto('/chat');
    await expect(aiMessages(page)).toHaveCount(1);
    await answer(page, [
      'Custom cakes',
      'More orders through Facebook and Instagram messages',
      'Dhanmondi, Mohammadpur and Lalmatia',
      '৳30,000 for 14 days',
    ]);
    await expect(aiMessages(page).last()).toContainText('What email should I use');
    await expect(emailField(page)).toBeVisible();
    await expect(emailField(page)).toHaveAccessibleDescription(/never share it/);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    // One primary action per state: the composer is gone at the email step.
    await expect(composer(page)).toHaveCount(0);
  });
});

test.describe('edge cases', () => {
  test('free text moves the script on like a quick reply', async ({ page }) => {
    await seedCheckpoint(page, 'start');
    await page.goto('/chat');
    await composer(page).fill('Birthday cakes and cupcakes');
    await composer(page).press('Enter');
    await expect(log(page).getByText('Birthday cakes and cupcakes')).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(2);
    await expect(aiMessages(page).last()).toContainText('What would you like your ads to bring');
  });

  test('a reload in the middle of the intake resumes it', async ({ page }) => {
    await seedCheckpoint(page, 'intake_in_progress');
    await page.goto('/chat');
    await expect(aiMessages(page)).toHaveCount(3);
    await page.reload();
    await expect(aiMessages(page)).toHaveCount(3);
    await expect(quickReply(page, 'All of Dhaka')).toBeVisible();
  });

  test('a quick reply moves keyboard focus to the message field; the email step takes it next', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'intake_in_progress');
    await page.goto('/chat');
    await quickReply(page, 'All of Dhaka').focus();
    await page.keyboard.press('Enter');
    await expect(composer(page)).toBeFocused();
    await quickReply(page, '৳15,000 for 7 days').click();
    await expect(emailField(page)).toBeFocused();
  });

  test('a reset to start in another tab starts a new intake here, instead of loading forever', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'intake_in_progress');
    await page.goto('/chat');
    await expect(aiMessages(page)).toHaveCount(3);

    // What Reset demo → Start does in another tab: the intake is gone from the shared demo.
    const otherTab = await context.newPage();
    await otherTab.goto('/sign-in');
    await otherTab.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: DEMO_STORAGE_KEY,
      value: JSON.stringify(buildCheckpoint('start')),
    });

    await expect(aiMessages(page)).toHaveCount(1);
    await expect(quickReply(page, 'Custom cakes')).toBeVisible();
  });

  test('a signed-in operator opening /chat goes to the admin panel', async ({ page }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/chat');
    await expect(page).toHaveURL('/admin');
  });

  test('a signed-in persona opening /chat is sent to /app/chat (D7)', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await page.goto('/chat');
    await expect(page).toHaveURL('/app/chat');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });

  // AC 3: until skeleton C builds the inbox, the takeover goes through the data layer's own
  // transition, applied to the checkpoint in Node.
  test('after Tanvir takes over at intake_in_progress, system notices stay hidden and the AI stays silent', async ({
    page,
  }) => {
    const checkpoint = buildCheckpoint('intake_in_progress');
    const intake = checkpoint.conversations.find((c) => c.organisationId === null);
    if (!intake) throw new Error('intake_in_progress has no intake conversation');
    let state = applySignIn(checkpoint, { email: 'tanvir@alias.example' });
    state = applyTakeOverConversation(state, { conversationId: intake.id });
    await seedDemo(page, applySignOut(state));

    await page.goto('/chat');
    await expect(log(page).getByRole('listitem').first()).toBeVisible();
    await expect(log(page).locator('[data-author="system"]')).toHaveCount(0);
    // The AI's last question is no longer the last message, so no quick replies are offered.
    await expect(page.getByRole('list', { name: 'Suggested answers' })).toHaveCount(0);
    const aiBefore = await aiMessages(page).count();

    await composer(page).fill('Hello, is someone there?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(log(page).getByText('Hello, is someone there?')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'typing' })).toHaveCount(0);
    await expect(aiMessages(page)).toHaveCount(aiBefore);
  });

  test('at 375px nothing scrolls sideways, even with long quick replies', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start');
    await page.goto('/chat');
    await quickReply(page, 'Custom cakes').click();
    await expect(
      quickReply(page, 'More orders through Facebook and Instagram messages'),
    ).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme, asking and at the email step`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'intake_in_progress');
      await page.goto('/chat');
      await expect(quickReply(page, 'All of Dhaka')).toBeVisible();
      await expectNoAxeViolations(page);
      await answer(page, ['All of Dhaka', '৳15,000 for 7 days']);
      await expect(emailField(page)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  for (const [name, email] of [
    ['an empty email', ''],
    ['a malformed email', 'not-an-email'],
  ] as const) {
    test(`${name} is not submitted: the visitor stays on /chat, signed out`, async ({ page }) => {
      await seedCheckpoint(page, 'intake_in_progress');
      await page.goto('/chat');
      await answer(page, ['All of Dhaka', '৳15,000 for 7 days']);
      await emailField(page).fill(email);
      await page.getByRole('button', { name: 'Continue' }).click();
      expect(
        await emailField(page).evaluate((input: HTMLInputElement) => input.validity.valid),
      ).toBe(false);
      await expect(page).toHaveURL('/chat');
      await expect(page.getByRole('combobox', { name: 'View as' })).toHaveText(/Signed out/);
    });
  }
});
