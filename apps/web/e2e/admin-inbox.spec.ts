import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import {
  adminNav,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  seedDemo,
} from './support';

// Full-page Messenger-style operator inbox (`/admin/inbox`): Return to dashboard, Unread toggle,
// channel filter tabs (`All`, `Website`, `WhatsApp`, `Messenger`), search, newest-first order, no
// auto-select on load, per-staff read tracking, takeover switch, and staff replies.

const conversationList = (page: Page) => page.getByRole('navigation', { name: 'Conversations' });
const unreadToggle = (page: Page) => page.getByRole('button', { name: /^Unread/ });
const channelTab = (page: Page, name: string) =>
  page.getByRole('tablist', { name: 'Filter conversations by channel' }).getByRole('tab', {
    name: new RegExp(`^${name}`),
  });
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search conversations' });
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
  test('full-page inbox hides admin nav and Return to dashboard restores it, even from a deep link', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/inbox?conversation=conversation-shapla');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(adminNav(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Shapla Weaves' })).toBeVisible();

    await page.getByRole('link', { name: 'Return to dashboard' }).click();
    await expect(page).toHaveURL('/admin');
    await expect(pageHeading(page, 'Dashboard')).toBeVisible();
    await expect(adminNav(page)).toBeVisible();
  });

  test('at start as Nusrat: no auto-selection, Unread 2, channel counts 2/0/1/1, per-staff read tracking', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    await expect(page.getByText('No conversation selected')).toBeVisible();
    await expect(conversationList(page).locator('[aria-current="true"]')).toHaveCount(0);
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(page, 'All').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(page, 'Website').locator('[data-slot="badge"]')).toHaveText('0');
    await expect(channelTab(page, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(page, 'Messenger').locator('[data-slot="badge"]')).toHaveText('1');

    // Click Shapla Weaves -> marks read for Nusrat only (Unread drops 2 -> 1).
    await conversationList(page)
      .getByRole('link', { name: /Shapla Weaves/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Shapla Weaves' })).toBeVisible();
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('1');

    // Unread + Messenger now has zero unread items.
    await unreadToggle(page).click();
    await expect(unreadToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await channelTab(page, 'Messenger').click();
    await expect(page.getByText('No unread Messenger conversations')).toBeVisible();

    // Unread + All shows only Kanchan Catering.
    await channelTab(page, 'All').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(
      'Kanchan Catering',
    );

    // Tanvir in another tab still sees Unread 1 (Kanchan Catering).
    const tanvir = await context.newPage();
    await prepareDemo(tanvir, 'tanvir');
    await tanvir.goto('/admin/inbox');
    await expect(unreadToggle(tanvir).locator('[data-slot="badge"]')).toHaveText('1');
  });

  test('at results_in: channel counts combine with search for Nusrat and Tanvir', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('3');
    await expect(channelTab(page, 'All').locator('[data-slot="badge"]')).toHaveText('3');
    await expect(channelTab(page, 'Website').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(page, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(page, 'Messenger').locator('[data-slot="badge"]')).toHaveText('1');

    await searchBox(page).fill('Bake');
    await channelTab(page, 'Website').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(
      'Kanchan Bake House',
    );

    await channelTab(page, 'WhatsApp').click();
    await expect(page.getByText('No matching conversations')).toBeVisible();

    const tanvir = await context.newPage();
    await prepareDemo(tanvir, 'tanvir');
    await tanvir.goto('/admin/inbox');
    await expect(unreadToggle(tanvir).locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(tanvir, 'All').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(tanvir, 'Website').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(tanvir, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(tanvir, 'Messenger').locator('[data-slot="badge"]')).toHaveText('0');
  });

  test('live incoming client message stays read while open, then becomes unread after switching or leaving', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Bake House');
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('1');

    const farzana = await context.newPage();
    await prepareDemo(farzana, 'farzana');
    await farzana.goto('/app/chat');
    await farzana
      .getByRole('textbox', { name: 'Message Alias' })
      .fill('Checking in on the results.');
    await farzana.getByRole('textbox', { name: 'Message Alias' }).press('Enter');

    await expect(staffLog(page)).toContainText('Checking in on the results.');
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('1');

    // Switch to Kanchan Catering -> both are now read (Unread 0). Then Farzana writes again.
    await conversationList(page)
      .getByRole('link', { name: /Kanchan Catering/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('0');

    await farzana.getByRole('textbox', { name: 'Message Alias' }).fill('One more question!');
    await farzana.getByRole('textbox', { name: 'Message Alias' }).press('Enter');
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('1');
  });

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
  test('newest message comes first, no conversation auto-opens on initial load', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
    await page.goto('/admin/inbox');
    const links = conversationList(page).getByRole('link');
    await expect(links).toHaveCount(2);
    await expect(links.first()).toContainText('New visitor');
    await expect(links.first()).toContainText('Website');
    await expect(links.first()).toContainText('AI answering');
    await expect(links.nth(1)).toContainText('Kanchan Catering');
    await expect(links.nth(1)).toContainText('WhatsApp');
    await expect(links.nth(1)).toContainText('Waiting for staff');
    await expect(conversationList(page).locator('[aria-current="true"]')).toHaveCount(0);
    await expect(page.getByText('No conversation selected')).toBeVisible();

    await links.nth(1).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();
    await expect(page.getByText('Waiting for you to answer')).toBeVisible();
  });

  test('an unknown ?conversation= shows No conversation selected without falling back', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/inbox?conversation=no-such-conversation');
    await expect(page.getByText('No conversation selected')).toBeVisible();
    await expect(conversationList(page).locator('[aria-current="true"]')).toHaveCount(0);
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

  test('at 375px mobile shows list-only initially with no horizontal scroll, then thread on tap', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/inbox');
    await expect(conversationList(page)).toBeVisible();
    await expect(page.getByText('No conversation selected')).toBeHidden();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await conversationList(page)
      .getByRole('link', { name: /Shapla Weaves/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Shapla Weaves' })).toBeVisible();
    await expect(conversationList(page)).toBeHidden();
    await expect(page.getByRole('link', { name: 'Back to conversations' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
      await page.goto('/admin/inbox');
      await expect(page.getByText('No conversation selected')).toBeVisible();
      await expectNoAxeViolations(page);

      await openInbox(page, 'Kanchan Bake House');
      await expectNoAxeViolations(page);
    });
  }

  test('each selected channel tab contains its label and count without tablist horizontal overflow at 1280px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    const tablist = page.getByRole('tablist', { name: 'Filter conversations by channel' });
    for (const labelText of ['All', 'Website', 'WhatsApp', 'Messenger'] as const) {
      const tab = channelTab(page, labelText);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');

      const tabBox = await tab.boundingBox();
      const labelBox = await tab.getByText(labelText, { exact: true }).boundingBox();
      const badgeBox = await tab.locator('[data-slot="badge"]').boundingBox();
      expect(tabBox).not.toBeNull();
      expect(labelBox).not.toBeNull();
      expect(badgeBox).not.toBeNull();
      if (tabBox && labelBox && badgeBox) {
        expect(labelBox.width).toBeGreaterThan(4);
        expect(labelBox.x).toBeGreaterThanOrEqual(tabBox.x);
        expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(tabBox.x + tabBox.width + 0.5);
        expect(badgeBox.x).toBeGreaterThanOrEqual(tabBox.x);
        expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(tabBox.x + tabBox.width + 0.5);
      }

      const overflow = await tablist.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('error cases', () => {
  test("as Tanvir, Shapla Weaves' conversation is never listed or opened (D2)", async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/inbox?conversation=conversation-shapla');
    await expect(page.getByText('No conversation selected')).toBeVisible();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(
      'Kanchan Catering',
    );
    await expect(page.getByText('Shapla Weaves')).toHaveCount(0);
  });

  test('no conversations at all: the empty state', async ({ page }) => {
    const state = buildCheckpoint('start');
    await seedDemo(page, { ...state, conversations: [], messages: [] }, 'tanvir');
    await page.goto('/admin/inbox');
    await expect(page.getByText('No conversations yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Return to dashboard' })).toBeVisible();
  });
});
