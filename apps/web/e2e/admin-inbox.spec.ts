import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import { applyAiReply, applySendMessage } from '@/lib/data/conversations';
import { applySignIn, applySignOut } from '@/lib/data/session';
import {
  adminNav,
  DEMO_STORAGE_KEY,
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  seedDemo,
} from './support';

// Full-page Messenger-style operator inbox (`/admin/inbox`): Return to dashboard, Unread toggle,
// channel filter tabs (`All`, `Website`, `WhatsApp`, `Messenger`, `Instagram`), search, newest-first order, no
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

  test('at start as Nusrat: no auto-selection, Unread 6, channel counts 8/3/2/1/2, per-staff read tracking', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    await expect(page.getByText('No conversation selected')).toBeVisible();
    await expect(conversationList(page).locator('[aria-current="true"]')).toHaveCount(0);
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('6');
    await expect(channelTab(page, 'All').locator('[data-slot="badge"]')).toHaveText('8');
    await expect(channelTab(page, 'Website').locator('[data-slot="badge"]')).toHaveText('3');
    await expect(channelTab(page, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(page, 'Messenger').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(page, 'Instagram').locator('[data-slot="badge"]')).toHaveText('2');

    // Click Shapla Weaves -> marks read for Nusrat only (Unread drops 6 -> 5).
    await conversationList(page)
      .getByRole('link', { name: /Shapla Weaves/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Shapla Weaves' })).toBeVisible();
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('5');

    // Unread + Messenger now has zero unread items.
    await unreadToggle(page).click();
    await expect(unreadToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await channelTab(page, 'Messenger').click();
    await expect(page.getByText('No unread Messenger conversations')).toBeVisible();

    // Unread + All shows Padma, Catering, Sreemangal, Uttara, Gazipur (Karnafuli, Banani, Shapla read).
    await channelTab(page, 'All').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(5);
    await expect(conversationList(page).getByRole('link').first()).toContainText(
      'Padma Pottery House',
    );

    // Tanvir in another tab sees Unread 2 (Kanchan Catering and Sreemangal Leaf Co.; Gazipur already read).
    const tanvir = await context.newPage();
    await prepareDemo(tanvir, 'tanvir');
    await tanvir.goto('/admin/inbox');
    await expect(unreadToggle(tanvir).locator('[data-slot="badge"]')).toHaveText('2');
  });

  test('at results_in: channel counts combine with search for Nusrat and Tanvir', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('7');
    await expect(channelTab(page, 'All').locator('[data-slot="badge"]')).toHaveText('9');
    await expect(channelTab(page, 'Website').locator('[data-slot="badge"]')).toHaveText('4');
    await expect(channelTab(page, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(page, 'Messenger').locator('[data-slot="badge"]')).toHaveText('1');
    await expect(channelTab(page, 'Instagram').locator('[data-slot="badge"]')).toHaveText('2');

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
    await expect(unreadToggle(tanvir).locator('[data-slot="badge"]')).toHaveText('3');
    await expect(channelTab(tanvir, 'All').locator('[data-slot="badge"]')).toHaveText('4');
    await expect(channelTab(tanvir, 'Website').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(tanvir, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(tanvir, 'Messenger').locator('[data-slot="badge"]')).toHaveText('0');
    await expect(channelTab(tanvir, 'Instagram').locator('[data-slot="badge"]')).toHaveText('0');
  });

  test('Instagram is empty for Tanvir at start and results_in, while Nusrat sees Banani Botanicals and Uttara Fitwear', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/inbox');
    await expect(channelTab(page, 'Instagram').locator('[data-slot="badge"]')).toHaveText('0');

    await channelTab(page, 'Instagram').click();
    await expect(page.getByText('No Instagram conversations yet')).toHaveText(
      'No Instagram conversations yet',
    );
    await unreadToggle(page).click();
    await expect(page.getByText('No unread Instagram conversations')).toHaveText(
      'No unread Instagram conversations',
    );
    await searchBox(page).fill('Nonexistent');
    await expect(page.getByText('No matching conversations')).toHaveText(
      'No matching conversations',
    );

    const resultsPage = await context.newPage();
    await seedCheckpoint(resultsPage, 'results_in', { persona: 'tanvir' });
    await resultsPage.goto('/admin/inbox');
    await expect(channelTab(resultsPage, 'Instagram').locator('[data-slot="badge"]')).toHaveText(
      '0',
    );

    const nusratPage = await context.newPage();
    await seedCheckpoint(nusratPage, 'start', { persona: 'nusrat' });
    await nusratPage.goto('/admin/inbox');
    await expect(channelTab(nusratPage, 'Instagram').locator('[data-slot="badge"]')).toHaveText(
      '2',
    );
    await channelTab(nusratPage, 'Instagram').click();
    const igLinks = conversationList(nusratPage).getByRole('link');
    await expect(igLinks).toHaveCount(2);
    await expect(igLinks.nth(0)).toContainText('Banani Botanicals');
    await expect(igLinks.nth(1)).toContainText('Uttara Fitwear');
  });

  test('local test-seeded Instagram conversation renders counts, filter, list row, and chat header labels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    // Local test override only (never in mocks/): switch Shapla Weaves from messenger -> instagram.
    const base = buildCheckpoint('start');
    const updated = {
      ...base,
      conversations: base.conversations.map((c) =>
        c.id === 'conversation-shapla' ? { ...c, channel: 'instagram' as const } : c,
      ),
    };
    await seedDemo(page, updated, 'nusrat');
    await page.goto('/admin/inbox');

    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('6');
    await expect(channelTab(page, 'All').locator('[data-slot="badge"]')).toHaveText('8');
    await expect(channelTab(page, 'Website').locator('[data-slot="badge"]')).toHaveText('3');
    await expect(channelTab(page, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('2');
    await expect(channelTab(page, 'Messenger').locator('[data-slot="badge"]')).toHaveText('0');
    await expect(channelTab(page, 'Instagram').locator('[data-slot="badge"]')).toHaveText('3');

    await channelTab(page, 'Instagram').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(3);
    const shaplaRow = conversationList(page).getByRole('link', { name: /Shapla Weaves/ });
    await expect(shaplaRow.getByText('Shapla Weaves', { exact: true })).toHaveText('Shapla Weaves');
    await expect(shaplaRow.getByText('Instagram', { exact: true })).toHaveText('Instagram');

    await shaplaRow.click();
    await expect(page.getByRole('heading', { level: 2, name: 'Shapla Weaves' })).toBeVisible();
    await expect(
      page.locator('h2#open-conversation + span').getByText('Instagram', { exact: true }),
    ).toHaveText('Instagram');
    const detailsPanel = page.getByRole('complementary', { name: 'About this conversation' });
    await expect(detailsPanel.locator('dd').getByText('Instagram', { exact: true })).toHaveText(
      'Instagram',
    );
  });

  test('live incoming client message stays read while open, then becomes unread after switching or leaving', async ({
    page,
    context,
  }) => {
    const checkpoint = await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Bake House');
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('2');

    const kanchanConv = checkpoint.conversations.find(
      (c) => c.organisationId === ORGANISATIONS.kanchanBakeHouse,
    );
    if (!kanchanConv) throw new Error('expected Kanchan Bake House conversation');

    // Simulate incoming client messages via demo-store until PR 7 wires /admin/inbox to the API.
    const farzanaTab = await context.newPage();
    await farzanaTab.goto('/sign-in');
    let nextState = applySignIn(checkpoint, { email: 'farzana@kanchanbakehouse.example' });
    nextState = applySendMessage(nextState, {
      conversationId: kanchanConv.id,
      text: 'Checking in on the results.',
    });
    await farzanaTab.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: DEMO_STORAGE_KEY,
      value: JSON.stringify(applySignOut(nextState)),
    });

    await expect(staffLog(page)).toContainText('Checking in on the results.');
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('2');

    // Switch to Kanchan Catering -> Unread drops 2 -> 1 (Sreemangal stays unread). Then Farzana writes again.
    await conversationList(page)
      .getByRole('link', { name: /Kanchan Catering/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('1');

    nextState = applySendMessage(nextState, {
      conversationId: kanchanConv.id,
      text: 'One more question!',
    });
    await farzanaTab.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: DEMO_STORAGE_KEY,
      value: JSON.stringify(applySignOut(nextState)),
    });
    await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('2');
  });

  test('from intake_in_progress: take over, reply, hand back updates the demo conversation cleanly', async ({
    page,
    context,
  }) => {
    const checkpoint = await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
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

    // Hand back: AI answers visitor messages again.
    await takeoverSwitch(page).click();
    await expect(takeoverSwitch(page)).not.toBeChecked();
    await expect(staffLog(page).getByText(HANDED_BACK)).toBeVisible();
    await expect(replyBox(page)).toBeDisabled();

    const intakeConv = checkpoint.conversations.find((c) => c.organisationId === null);
    if (!intakeConv) throw new Error('expected intake conversation');
    const savedRaw = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      DEMO_STORAGE_KEY,
    );
    const savedState = JSON.parse(savedRaw ?? '{}');
    const aiBefore = savedState.messages.filter(
      (m: { conversationId: string; author: string }) =>
        m.conversationId === intakeConv.id && m.author === 'ai',
    ).length;

    const visitorTab = await context.newPage();
    await visitorTab.goto('/sign-in');
    let afterVisitorReply = applySendMessage(applySignOut(savedState), {
      conversationId: intakeConv.id,
      text: 'Dhanmondi and Lalmatia',
    });
    afterVisitorReply = applyAiReply(afterVisitorReply, { conversationId: intakeConv.id });
    await visitorTab.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: DEMO_STORAGE_KEY,
      value: JSON.stringify(afterVisitorReply),
    });

    await expect(staffLog(page)).toContainText('Dhanmondi and Lalmatia');
    await expect(staffLog(page).locator('[data-author="ai"]')).toHaveCount(aiBefore + 1);
  });

  test('takeover and staff reply update Kanchan Bake House conversation state in the demo store', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Bake House');

    await takeoverSwitch(page).click();
    await expect(staffLog(page).getByText(TOOK_OVER)).toBeVisible();
    await replyBox(page).fill('Your brief is with me now, Farzana.');
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(staffLog(page).locator('[data-author="staff"]')).toContainText(
      'Your brief is with me now',
    );
    await page.reload();
    await conversationList(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await expect(staffLog(page).locator('[data-author="staff"]')).toContainText(
      'Your brief is with me now',
    );
  });

  test('the side panel links to the client and the draft brief', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Bake House');
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await expect(panel.getByText('Staff review')).toBeVisible();
    await panel.getByRole('link', { name: 'Open brief v1' }).click();
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
  });

  test('Campaign brief tab shows computed counts, core requirements, sections, and Ask client prefills or appends without sending', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await openInbox(page, 'Shapla Weaves');
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();

    const briefPanel = panel.getByRole('tabpanel', { name: 'Campaign brief' });
    await expect(briefPanel.getByText('11 of 20 provided')).toHaveText('11 of 20 provided');
    await expect(briefPanel.getByText('55%')).toHaveText('55%');
    await expect(briefPanel.getByText('6/6')).toHaveText('6/6');
    await expect(briefPanel.getByText('All core requirements captured')).toHaveText(
      'All core requirements captured',
    );

    for (const heading of [
      'Business Information',
      'Product / Service',
      'Campaign Strategy',
      'Target Audience (Stated)',
      'Budget',
      'Timeline',
      'Brand Identity & Creative',
      'Campaign Offers & Discounts',
      'Operations & Logistics',
    ]) {
      await expect(briefPanel.getByRole('heading', { name: heading, level: 3 })).toHaveText(
        heading,
      );
    }

    await expect(briefPanel.getByText('Handloom cotton sarees and scarves')).toHaveText(
      'Handloom cotton sarees and scarves',
    );
    await expect(briefPanel.getByText('৳40,000.00')).toHaveText('৳40,000.00');
    await expect(
      briefPanel.getByRole('button', { name: 'Take over to ask' }).first(),
    ).toBeDisabled();

    // Kanchan Bake House at results_in: 7 of 20 (35%), 5/6 core requirements
    await conversationList(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Bake House' })).toBeVisible();
    await expect(briefPanel.getByText('7 of 20 provided')).toHaveText('7 of 20 provided');
    await expect(briefPanel.getByText('35%')).toHaveText('35%');
    await expect(briefPanel.getByText('5/6')).toHaveText('5/6');
    const bakeCoreCard = briefPanel.locator('[data-slot="card"]').filter({
      has: page.getByRole('heading', { name: 'Core brief requirements' }),
    });
    await expect(bakeCoreCard.getByText('Product / Service', { exact: true })).toHaveText(
      'Product / Service',
    );

    // Kanchan Catering: 1 of 20 (5%), 1/6 core requirements + Ask client prefill & append
    await conversationList(page)
      .getByRole('link', { name: /Kanchan Catering/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Kanchan Catering' })).toBeVisible();
    await expect(briefPanel.getByText('1 of 20 provided')).toHaveText('1 of 20 provided');
    await expect(briefPanel.getByText('5%')).toHaveText('5%');
    await expect(briefPanel.getByText('1/6')).toHaveText('1/6');

    const cateringCoreCard = briefPanel.locator('[data-slot="card"]').filter({
      has: page.getByRole('heading', { name: 'Core brief requirements' }),
    });
    for (const needed of [
      'Product / Service',
      'Campaign Objective',
      'Target Audience',
      'Marketing Budget',
      'Timeline Duration',
    ]) {
      await expect(cateringCoreCard.getByText(needed, { exact: true })).toHaveText(needed);
    }

    await takeoverSwitch(page).click();
    const beforeCount = await staffLog(page).getByRole('listitem').count();

    const askWebsite = briefPanel.getByRole('button', { name: 'Ask client about Website' });
    await askWebsite.click();
    await expect(page.getByText('Question for Website loaded into reply composer')).toBeVisible();
    await expect(replyBox(page)).toHaveValue(
      'Do you have a website, Facebook page link, or storefront we should link to in the ads?',
    );
    await expect(staffLog(page).getByRole('listitem')).toHaveCount(beforeCount);

    await replyBox(page).fill('Hi team,');
    await briefPanel.getByRole('button', { name: 'Ask client about Price' }).click();
    await expect(replyBox(page)).toHaveValue(
      "Hi team,\n\nWhat is the standard retail price or price range for what we're promoting?",
    );
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(replyBox(page)).toHaveValue('');
    await expect(staffLog(page).getByRole('listitem')).toHaveCount(beforeCount + 1);
  });

  test('inline fact edit works without takeover for text, list, and money fields and syncs to Client facts', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Catering');
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();

    const briefPanel = panel.getByRole('tabpanel', { name: 'Campaign brief' });
    await expect(briefPanel.getByText('1 of 20 provided')).toHaveText('1 of 20 provided');
    await expect(briefPanel.getByText('5%')).toHaveText('5%');
    await expect(briefPanel.getByText('1/6')).toHaveText('1/6');

    // Captured fields stay read-only without an edit button.
    await expect(briefPanel.getByRole('button', { name: 'Edit Company' })).toHaveCount(0);

    // Open Edit Website and cancel: value remains Missing and focus returns to Edit Website.
    const editWebsite = briefPanel.getByRole('button', { name: 'Edit Website' });
    await editWebsite.click();
    const websiteInput = briefPanel.getByRole('textbox', { name: 'Value for Website' });
    await expect(websiteInput).toBeFocused();
    await websiteInput.fill('https://discarded.example');
    await briefPanel.getByRole('button', { name: 'Cancel' }).click();
    await expect(editWebsite).toBeFocused();
    await expect(briefPanel.getByText('1 of 20 provided')).toHaveText('1 of 20 provided');

    // Reopen and Save via Enter key; focus moves to the captured value (not document.body).
    await editWebsite.click();
    await briefPanel
      .getByRole('textbox', { name: 'Value for Website' })
      .fill('https://kanchan.example');
    await briefPanel.getByRole('textbox', { name: 'Value for Website' }).press('Enter');

    const websiteRow = briefPanel.locator('dl > div').filter({
      has: page.locator('dt > span').filter({ hasText: 'Website' }),
    });
    await expect(websiteRow.locator('[data-slot="badge"]')).toHaveText('Captured');
    await expect(websiteRow.locator('dd')).toHaveText('https://kanchan.example');
    await expect(websiteRow.locator('dd')).toBeFocused();
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('DD');
    await expect(briefPanel.getByRole('button', { name: 'Edit Website' })).toHaveCount(0);
    await expect(briefPanel.getByRole('button', { name: 'Ask client about Website' })).toHaveCount(
      0,
    );
    await expect(briefPanel.getByText('2 of 20 provided')).toHaveText('2 of 20 provided');
    await expect(briefPanel.getByText('10%')).toHaveText('10%');
    await expect(briefPanel.getByText('1/6')).toHaveText('1/6');

    // Reload Inbox to verify the edit persisted in the store, then edit list (Colors) and money (Budget Status) fields.
    await page.reload();
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    await expect(websiteRow.locator('dd')).toHaveText('https://kanchan.example');
    await expect(briefPanel.getByText('2 of 20 provided')).toHaveText('2 of 20 provided');

    await briefPanel.getByRole('button', { name: 'Edit Colors' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Colors' }).fill('Crimson, Gold');
    await briefPanel.getByRole('button', { name: 'Save' }).click();

    const colorsRow = briefPanel.locator('dl > div').filter({
      has: page.locator('dt > span').filter({ hasText: 'Colors' }),
    });
    await expect(colorsRow.locator('dd li').nth(0)).toHaveText('Crimson');
    await expect(colorsRow.locator('dd li').nth(1)).toHaveText('Gold');
    await expect(colorsRow.locator('dd')).toBeFocused();
    await expect(briefPanel.getByText('3 of 20 provided')).toHaveText('3 of 20 provided');
    await expect(briefPanel.getByText('15%')).toHaveText('15%');
    await expect(briefPanel.getByText('1/6')).toHaveText('1/6');

    await briefPanel.getByRole('button', { name: 'Edit Budget Status' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Budget Status' }).fill('25000');
    await briefPanel.getByRole('button', { name: 'Save' }).click();

    const budgetRow = briefPanel.locator('dl > div').filter({
      has: page.locator('dt > span').filter({ hasText: 'Budget Status' }),
    });
    await expect(budgetRow.locator('dd')).toHaveText('৳25,000.00');
    await expect(budgetRow.locator('dd')).toBeFocused();
    await expect(briefPanel.getByText('4 of 20 provided')).toHaveText('4 of 20 provided');
    await expect(briefPanel.getByText('20%')).toHaveText('20%');
    await expect(briefPanel.getByText('2/6')).toHaveText('2/6');
  });
});

test.describe('edge cases', () => {
  test('newest message comes first, no conversation auto-opens on initial load', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
    await page.goto('/admin/inbox');
    const links = conversationList(page).getByRole('link');
    await expect(links).toHaveCount(4);
    await expect(links.first()).toContainText('New visitor');
    await expect(links.first()).toContainText('Website');
    await expect(links.first()).toContainText('AI answering');
    await expect(links.nth(1)).toContainText('Kanchan Catering');
    await expect(links.nth(1)).toContainText('WhatsApp');
    await expect(links.nth(1)).toContainText('Waiting for staff');
    await expect(links.nth(2)).toContainText('Sreemangal Leaf Co.');
    await expect(links.nth(2)).toContainText('Website');
    await expect(links.nth(2)).toContainText('Waiting for staff');
    await expect(links.nth(3)).toContainText('Gazipur Green Nursery');
    await expect(links.nth(3)).toContainText('WhatsApp');
    await expect(links.nth(3)).toContainText('Staff answering');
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

    const tanvirPanel = tanvir.getByRole('complementary', { name: 'About this conversation' });
    await tanvirPanel.getByRole('tab', { name: 'Campaign brief' }).click();
    await expect(
      tanvirPanel.getByRole('button', { name: 'Nusrat Jahan is answering' }).first(),
    ).toBeDisabled();
  });

  test('Campaign brief tab shows visitor empty state for ongoing intake', async ({ page }) => {
    await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
    await openInbox(page, 'New visitor');
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    await expect(panel.getByText('Client brief starts after intake')).toBeVisible();
  });

  test('at 375px mobile Campaign brief Ask client closes Sheet and focuses composer without overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Catering');
    await takeoverSwitch(page).click();

    await page.getByRole('button', { name: 'Conversation details' }).click();
    const dialog = page.getByRole('dialog', { name: 'About this conversation' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('tab', { name: 'Campaign brief' }).click();
    await dialog.getByRole('button', { name: 'Ask client about Website' }).click();

    await expect(dialog).toBeHidden();
    await expect(replyBox(page)).toBeFocused();
    await expect(replyBox(page)).toHaveValue(
      'Do you have a website, Facebook page link, or storefront we should link to in the ads?',
    );
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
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
      await page.getByRole('tab', { name: 'Campaign brief' }).click();
      await expectNoAxeViolations(page);
      await page.getByRole('button', { name: 'Edit Website' }).click();
      await expectNoAxeViolations(page);
      await page.getByRole('textbox', { name: 'Value for Website' }).press('Escape');
      await expect(page.getByRole('button', { name: 'Edit Website' })).toBeFocused();
    });
  }

  test('at 375px mobile inline fact edit inside Sheet saves without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Catering');

    await page.getByRole('button', { name: 'Conversation details' }).click();
    const dialog = page.getByRole('dialog', { name: 'About this conversation' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('tab', { name: 'Campaign brief' }).click();

    await dialog.getByRole('button', { name: 'Edit Website' }).click();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await dialog
      .getByRole('textbox', { name: 'Value for Website' })
      .fill('https://mobile-kanchan.example');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect(dialog.getByText('https://mobile-kanchan.example')).toHaveText(
      'https://mobile-kanchan.example',
    );
    await expect(dialog.getByText('2 of 20 provided')).toHaveText('2 of 20 provided');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('each selected channel tab contains its label and count without tablist horizontal overflow at 1280px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    const tablist = page.getByRole('tablist', { name: 'Filter conversations by channel' });
    await expect(tablist.getByRole('tab')).toHaveCount(5);
    for (const labelText of ['All', 'Website', 'WhatsApp', 'Messenger', 'Instagram'] as const) {
      const tab = channelTab(page, labelText);
      await expect(tab).toBeVisible();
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

  test('at 375px mobile selecting Instagram tab shows empty state without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/inbox');
    await channelTab(page, 'Instagram').click();
    await expect(page.getByText('No Instagram conversations yet')).toHaveText(
      'No Instagram conversations yet',
    );
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('error cases', () => {
  test('as Tanvir, Shapla Weaves, Padma Pottery, Karnafuli, Banani, and Uttara conversations are never listed or opened (D2)', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    for (const blockedConv of [
      'conversation-shapla',
      'conversation-padma',
      'conversation-karnafuli',
      'conversation-banani',
      'conversation-uttara',
    ]) {
      await page.goto(`/admin/inbox?conversation=${blockedConv}`);
      await expect(page.getByText('No conversation selected')).toBeVisible();
      await expect(conversationList(page).getByRole('link')).toHaveCount(3);
      await expect(conversationList(page).getByRole('link').first()).toContainText(
        'Kanchan Catering',
      );
      await expect(conversationList(page).getByRole('link').nth(1)).toContainText(
        'Sreemangal Leaf Co.',
      );
      await expect(conversationList(page).getByRole('link').nth(2)).toContainText(
        'Gazipur Green Nursery',
      );
      for (const hiddenName of [
        'Shapla Weaves',
        'Padma Pottery House',
        'Karnafuli Leatherworks',
        'Banani Botanicals',
        'Uttara Fitwear',
      ]) {
        await expect(page.getByText(hiddenName)).toHaveCount(0);
      }
    }
  });

  test('at start as Nusrat: #1–#6 render channel rows, Campaign brief counts, and Suggestions states cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/inbox');

    const scenarios = [
      {
        name: 'Padma Pottery House',
        channel: 'Website',
        stateText: 'AI answering',
        briefProvided: '6 of 20 provided',
        briefPercent: '30%',
        coreRatio: '4/6',
        suggestionHeading: 'Alias AI is answering this conversation. Take over to reply.',
        canReply: false,
      },
      {
        name: 'Sreemangal Leaf Co.',
        channel: 'Website',
        stateText: 'Waiting for staff',
        briefProvided: '12 of 20 provided',
        briefPercent: '60%',
        coreRatio: '6/6',
        suggestionHeading: 'Suggested replies (3)',
        canReply: false,
      },
      {
        name: 'Karnafuli Leatherworks',
        channel: 'Website',
        stateText: 'Staff answering',
        briefProvided: '12 of 20 provided',
        briefPercent: '60%',
        coreRatio: '6/6',
        suggestionHeading: 'Awaiting client response',
        canReply: true,
      },
      {
        name: 'Banani Botanicals',
        channel: 'Instagram',
        stateText: 'AI answering',
        briefProvided: '12 of 20 provided',
        briefPercent: '60%',
        coreRatio: '6/6',
        suggestionHeading: 'Alias AI is answering this conversation. Take over to reply.',
        canReply: false,
      },
      {
        name: 'Uttara Fitwear',
        channel: 'Instagram',
        stateText: 'Waiting for staff',
        briefProvided: '13 of 20 provided',
        briefPercent: '65%',
        coreRatio: '6/6',
        suggestionHeading: 'Suggested replies (3)',
        canReply: false,
      },
      {
        name: 'Gazipur Green Nursery',
        channel: 'WhatsApp',
        stateText: 'Staff answering',
        briefProvided: '13 of 20 provided',
        briefPercent: '65%',
        coreRatio: '6/6',
        suggestionHeading: 'Awaiting client response',
        canReply: false,
      },
    ] as const;

    for (const item of scenarios) {
      const row = conversationList(page).getByRole('link', { name: new RegExp(item.name) });
      await expect(row.getByText(item.channel, { exact: true })).toHaveText(item.channel);
      await expect(row.getByText(item.stateText, { exact: true })).toHaveText(item.stateText);

      await row.click();
      await expect(page.getByRole('heading', { level: 2, name: item.name })).toBeVisible();

      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Campaign brief' }).click();
      const briefTab = panel.getByRole('tabpanel', { name: 'Campaign brief' });
      await expect(briefTab.getByText(item.briefProvided)).toHaveText(item.briefProvided);
      await expect(briefTab.getByText(item.briefPercent)).toHaveText(item.briefPercent);
      await expect(briefTab.getByText(item.coreRatio)).toHaveText(item.coreRatio);

      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      const suggestionsTab = panel.getByRole('tabpanel', { name: 'Suggestions' });
      await expect(suggestionsTab.getByText(item.suggestionHeading)).toHaveText(
        item.suggestionHeading,
      );
      if (item.canReply) {
        await expect(
          suggestionsTab.getByText('You have answered the latest client message.'),
        ).toHaveText('You have answered the latest client message.');
        await expect(
          suggestionsTab.getByRole('button', { name: 'Use in reply' }).first(),
        ).toBeEnabled();
      } else {
        await expect(
          suggestionsTab.getByRole('button', { name: 'Use in reply' }).first(),
        ).toBeDisabled();
      }
    }
  });

  test('as Tanvir, unassigned Instagram conversations are excluded and deep links do not open (D2)', async ({
    page,
  }) => {
    for (const blockedId of ['conversation-banani', 'conversation-uttara']) {
      await seedCheckpoint(page, 'start', { persona: 'tanvir' });
      await page.goto(`/admin/inbox?conversation=${blockedId}`);

      await expect(page.getByText('No conversation selected')).toBeVisible();
      await expect(unreadToggle(page).locator('[data-slot="badge"]')).toHaveText('2');
      await expect(channelTab(page, 'All').locator('[data-slot="badge"]')).toHaveText('3');
      await expect(channelTab(page, 'Website').locator('[data-slot="badge"]')).toHaveText('1');
      await expect(channelTab(page, 'WhatsApp').locator('[data-slot="badge"]')).toHaveText('2');
      await expect(channelTab(page, 'Messenger').locator('[data-slot="badge"]')).toHaveText('0');
      await expect(channelTab(page, 'Instagram').locator('[data-slot="badge"]')).toHaveText('0');

      await channelTab(page, 'Instagram').click();
      await expect(page.getByText('No Instagram conversations yet')).toHaveText(
        'No Instagram conversations yet',
      );
    }
  });

  test('no conversations at all: the empty state', async ({ page }) => {
    const state = buildCheckpoint('start');
    await seedDemo(page, { ...state, conversations: [], messages: [] }, 'tanvir');
    await page.goto('/admin/inbox');
    await expect(page.getByText('No conversations yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Return to dashboard' })).toBeVisible();
  });

  test('inline edit rejects blank text, empty list, and invalid or negative BDT values', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await openInbox(page, 'Kanchan Catering');
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();

    const briefPanel = panel.getByRole('tabpanel', { name: 'Campaign brief' });

    await briefPanel.getByRole('button', { name: 'Edit Website' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Website' }).fill('   ');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText('Enter a value before saving.');
    await briefPanel.getByRole('button', { name: 'Cancel' }).click();

    await briefPanel.getByRole('button', { name: 'Edit Colors' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Colors' }).fill(' , , ');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText(
      'Enter at least one comma-separated item.',
    );
    await briefPanel.getByRole('button', { name: 'Cancel' }).click();

    await briefPanel.getByRole('button', { name: 'Edit Budget Status' }).click();
    const budgetInput = briefPanel.getByRole('textbox', { name: 'Value for Budget Status' });
    await budgetInput.fill('-50');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText(
      'Enter a valid non-negative BDT amount.',
    );

    await budgetInput.fill('abc');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText(
      'Enter a valid non-negative BDT amount.',
    );
    await briefPanel.getByRole('button', { name: 'Cancel' }).click();

    await expect(briefPanel.getByText('1 of 20 provided')).toHaveText('1 of 20 provided');
    await expect(briefPanel.getByText('1/6')).toHaveText('1/6');
  });
});

test.describe('Suggestions tab', () => {
  test.describe('happy paths', () => {
    test('Kanchan Catering: disabled before takeover, prefills without sending, and flips to Awaiting client response after reply', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'start', { persona: 'tanvir' });
      await openInbox(page, 'Kanchan Catering');

      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      const tabPanel = panel.getByRole('tabpanel', { name: 'Suggestions' });

      await expect(tabPanel.getByText('Demo suggestions')).toHaveText('Demo suggestions');
      await expect(tabPanel.getByText('Suggested replies (3)')).toHaveText('Suggested replies (3)');
      await expect(
        tabPanel.getByText(
          'Responding to: “Hello! We cater weddings and holud events in Dhaka. Can Alias help us get bookings for the winter season?”',
        ),
      ).toBeVisible();

      const firstUse = tabPanel.getByRole('button', { name: 'Use in reply' }).first();
      await expect(firstUse).toBeDisabled();
      await expect(firstUse).toHaveAccessibleDescription('Take over to reply');
      await expect(tabPanel.getByText('Take over to reply')).toHaveText('Take over to reply');

      await takeoverSwitch(page).click();
      await expect(firstUse).toBeEnabled();

      const messageCountBeforeUse = await staffLog(page).getByRole('listitem').count();
      expect(messageCountBeforeUse).toBeGreaterThan(0);
      // Friendly suggestion loads into composer without sending and focuses it.
      await tabPanel.getByRole('button', { name: 'Use in reply' }).nth(1).click();
      await expect(replyBox(page)).toBeFocused();
      await expect(replyBox(page)).toHaveValue(
        'Thanks for writing in about Kanchan Catering! I have noted your update and am taking a closer look right now. Is there anything else you want us to prioritize for your campaign?',
      );
      await expect(staffLog(page).getByRole('listitem')).toHaveCount(messageCountBeforeUse);

      await page.getByRole('button', { name: 'Send' }).click();
      await expect(tabPanel.getByText('Awaiting client response')).toHaveText(
        'Awaiting client response',
      );
      await expect(tabPanel.getByText('You have answered the latest client message.')).toHaveText(
        'You have answered the latest client message.',
      );
      await expect(tabPanel.getByText('Follow-up options (3)')).toHaveText('Follow-up options (3)');
      await expect(tabPanel.getByText('Optional nudge')).toHaveText('Optional nudge');
    });

    test('Shapla Weaves: ai_handling shows AI note + Follow-up options, and takeover flips to Suggested replies', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'start', { persona: 'nusrat' });
      await openInbox(page, 'Shapla Weaves');

      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      const tabPanel = panel.getByRole('tabpanel', { name: 'Suggestions' });

      await expect(
        tabPanel.getByText('Alias AI is answering this conversation. Take over to reply.'),
      ).toHaveText('Alias AI is answering this conversation. Take over to reply.');
      await expect(tabPanel.getByText('Follow-up options (3)')).toHaveText('Follow-up options (3)');
      await expect(tabPanel.getByText('You have answered the latest client message.')).toHaveCount(
        0,
      );

      await takeoverSwitch(page).click();
      await expect(tabPanel.getByText('Suggested replies (3)')).toHaveText('Suggested replies (3)');
    });

    test('live client reply after staff takeover switches Suggestions back to Suggested replies', async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'results_in', { persona: 'tanvir' });
      await openInbox(page, 'Kanchan Bake House');

      await takeoverSwitch(page).click();
      await replyBox(page).fill('Checking your results now.');
      await replyBox(page).press('Enter');

      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      const tabPanel = panel.getByRole('tabpanel', { name: 'Suggestions' });
      await expect(tabPanel.getByText('Awaiting client response')).toHaveText(
        'Awaiting client response',
      );

      const savedRaw = await page.evaluate(
        (key) => window.localStorage.getItem(key),
        DEMO_STORAGE_KEY,
      );
      const savedState = JSON.parse(savedRaw ?? '{}');
      const kanchanConv = savedState.conversations.find(
        (c: { organisationId: string | null }) =>
          c.organisationId === ORGANISATIONS.kanchanBakeHouse,
      );
      if (!kanchanConv) throw new Error('expected Kanchan Bake House conversation');

      const clientTab = await context.newPage();
      await clientTab.goto('/sign-in');
      const updatedState = applySendMessage(
        applySignIn(savedState, { email: 'farzana@kanchanbakehouse.example' }),
        {
          conversationId: kanchanConv.id,
          text: 'Can we boost Stories next week?',
        },
      );
      await clientTab.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
        key: DEMO_STORAGE_KEY,
        value: JSON.stringify(applySignOut(updatedState)),
      });

      await expect(tabPanel.getByText('Suggested replies (3)')).toHaveText('Suggested replies (3)');
      await expect(
        tabPanel.getByText('Responding to: “Can we boost Stories next week?”'),
      ).toBeVisible();
    });

    test('New visitor at intake_in_progress shows rule (c) AI answering + Follow-up options', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'intake_in_progress', { persona: 'tanvir' });
      await openInbox(page, 'New visitor');

      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      const tabPanel = panel.getByRole('tabpanel', { name: 'Suggestions' });

      await expect(
        tabPanel.getByText('Alias AI is answering this conversation. Take over to reply.'),
      ).toHaveText('Alias AI is answering this conversation. Take over to reply.');
      await expect(tabPanel.getByText('Follow-up options (3)')).toHaveText('Follow-up options (3)');
      await expect(
        tabPanel.getByRole('button', { name: 'Use in reply' }).first(),
      ).toHaveAccessibleDescription('Take over to reply');
    });
  });

  test.describe('edge cases', () => {
    test('appends suggestion after existing draft text, handles empty visitor, and works in 375px Sheet + both themes', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'start', { persona: 'tanvir' });
      await openInbox(page, 'Kanchan Catering');
      await takeoverSwitch(page).click();
      await replyBox(page).fill('Existing draft line.');

      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      await panel.getByRole('button', { name: 'Use in reply' }).first().click();
      await expect(replyBox(page)).toHaveValue(
        /^Existing draft line\.\n\nThank you for your message regarding Kanchan Catering\./,
      );

      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme });
        await expectNoAxeViolations(page);
      }

      // 375px mobile Sheet -> Suggestions -> Use in reply closes Sheet without overflow.
      await page.setViewportSize({ width: 375, height: 812 });
      await page.getByRole('button', { name: 'Conversation details' }).click();
      const sheet = page.getByRole('dialog', { name: 'About this conversation' });
      await sheet.getByRole('tab', { name: 'Suggestions' }).click();
      await sheet.getByRole('button', { name: 'Use in reply' }).first().click();
      await expect(sheet).toHaveCount(0);
      await expect(replyBox(page)).toBeFocused();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('visitor with zero client messages renders empty Suggestions state', async ({ page }) => {
      const state = buildCheckpoint('intake_in_progress');
      const visitorConv = state.conversations.find((c) => c.organisationId === null);
      if (!visitorConv) throw new Error('Expected visitor intake conversation');
      const filteredMessages = state.messages.filter(
        (m) => m.conversationId !== visitorConv.id || m.author === 'ai',
      );
      await seedDemo(page, { ...state, messages: filteredMessages }, 'tanvir');

      await page.setViewportSize({ width: 1280, height: 800 });
      await openInbox(page, 'New visitor');
      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      await expect(panel.getByText('Suggestions appear when the client writes.')).toHaveText(
        'Suggestions appear when the client writes.',
      );
      await expect(
        panel.getByText('Once the client sends a message, scripted reply options appear here.'),
      ).toHaveText('Once the client sends a message, scripted reply options appear here.');
      await expect(panel.getByText('Take over to reply')).toHaveCount(0);
      await expect(
        panel.getByText(
          'Scripted demo templates based on conversation state, not generated by AI.',
        ),
      ).toHaveCount(1);
    });
  });

  test.describe('error cases', () => {
    test('multi-staff gating disables Use in reply when another staff member holds takeover', async ({
      page,
    }) => {
      const base = buildCheckpoint('results_in');
      const kanchanConv = base.conversations.find(
        (c) => c.organisationId === 'org-kanchan-bake-house',
      );
      if (!kanchanConv) throw new Error('Expected Kanchan Bake House conversation');
      const updated = {
        ...base,
        conversations: base.conversations.map((c) =>
          c.id === kanchanConv.id
            ? { ...c, state: 'staff_handling' as const, assignedStaffId: 'persona-nusrat' }
            : c,
        ),
      };
      await seedDemo(page, updated, 'tanvir');

      await page.setViewportSize({ width: 1280, height: 800 });
      await openInbox(page, 'Kanchan Bake House');
      const panel = page.getByRole('complementary', { name: 'About this conversation' });
      await panel.getByRole('tab', { name: 'Suggestions' }).click();
      const useBtn = panel.getByRole('button', { name: 'Use in reply' }).first();
      await expect(useBtn).toBeDisabled();
      await expect(useBtn).toHaveAccessibleDescription('Nusrat Jahan is answering');
      await expect(panel.getByText('Nusrat Jahan is answering')).toHaveText(
        'Nusrat Jahan is answering',
      );
      const describedBy = await useBtn.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      await expect(panel.locator(`[id="${describedBy}"]`)).toHaveCount(1);
    });
  });
});

async function probeVarColor(page: Page, cssVar: `--${string}`): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, cssVar);
}

async function probeVarBackground(
  page: Page,
  cssVar: `--${string}`,
  opacityPercent = 100,
): Promise<string> {
  return page.evaluate(
    ({ name, pct }) => {
      const probe = document.createElement('span');
      probe.style.backgroundColor =
        pct === 100 ? `var(${name})` : `color-mix(in oklab, var(${name}) ${pct}%, transparent)`;
      document.body.append(probe);
      const value = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return value;
    },
    { name: cssVar, pct: opacityPercent },
  );
}

function colorAlpha(cssColor: string): number {
  const slashMatch = cssColor.match(/\/\s*([\d.]+)\s*\)$/);
  if (slashMatch?.[1]) return Number(slashMatch[1]);
  const rgbaMatch = cssColor.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/);
  if (rgbaMatch?.[1]) return Number(rgbaMatch[1]);
  return 1;
}

const CHANNEL_TOKEN_VARS = [
  { label: 'Website', cssVar: '--channel-website' as const, org: 'Kanchan Bake House' },
  { label: 'WhatsApp', cssVar: '--channel-whatsapp' as const, org: 'Kanchan Catering' },
  { label: 'Messenger', cssVar: '--channel-messenger' as const, org: 'Shapla Weaves' },
] as const;

test.describe('Channel colours', () => {
  test.describe('happy paths', () => {
    test('resolves --channel-* accents across filter tabs, list avatar rings, list labels, and chat header', async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
      await page.goto('/admin/inbox');

      const allTab = channelTab(page, 'All');
      await expect(allTab.locator('[data-slot="channel-underline"]')).toHaveCount(0);

      for (const { label, cssVar, org } of CHANNEL_TOKEN_VARS) {
        const expectedColor = await probeVarColor(page, cssVar);
        const expectedActiveBg = await probeVarBackground(page, cssVar, 100);
        const expectedFaintBg = await probeVarBackground(page, cssVar, 35);
        expect(colorAlpha(expectedActiveBg)).toBe(1);
        expect(colorAlpha(expectedFaintBg)).toBeGreaterThan(0);
        expect(colorAlpha(expectedFaintBg)).toBeLessThan(1);

        const tab = channelTab(page, label);
        const tabIconColor = await tab
          .locator('svg')
          .first()
          .evaluate((el) => getComputedStyle(el).color);
        expect(tabIconColor).toBe(expectedColor);

        // Inactive initially (All is selected): faint underline matches 35% channel colour.
        const underline = tab.locator('[data-slot="channel-underline"]');
        await expect(underline).toHaveCSS('background-color', expectedFaintBg);
        const inactiveUnderlineBg = await underline.evaluate(
          (el) => getComputedStyle(el).backgroundColor,
        );
        expect(colorAlpha(inactiveUnderlineBg)).toBeLessThan(1);

        // Active when selected: stronger full-alpha underline (waits for 150ms transition-colors).
        await tab.click();
        await expect(underline).toHaveCSS('background-color', expectedActiveBg);
        const activeUnderlineBg = await underline.evaluate(
          (el) => getComputedStyle(el).backgroundColor,
        );
        expect(colorAlpha(activeUnderlineBg)).toBe(1);

        const row = conversationList(page).getByRole('link').first();
        await expect(row.getByText(org, { exact: true })).toHaveText(org);
        const avatarShadow = await row
          .locator('[data-slot="avatar"]')
          .evaluate((el) => getComputedStyle(el).boxShadow);
        expect(avatarShadow).toContain(expectedColor);

        const rowChannelSpan = row.getByText(label, { exact: true }).locator('..');
        expect(await rowChannelSpan.evaluate((el) => getComputedStyle(el).color)).toBe(
          expectedColor,
        );
        expect(
          await rowChannelSpan.locator('svg').evaluate((el) => getComputedStyle(el).color),
        ).toBe(expectedColor);

        await row.click();
        await expect(page.getByRole('heading', { level: 2, name: org })).toBeVisible();
        const headerChannel = page.locator('h2#open-conversation + span');
        await expect(headerChannel.getByText(label, { exact: true })).toHaveText(label);
        expect(await headerChannel.evaluate((el) => getComputedStyle(el).color)).toBe(
          expectedColor,
        );
        expect(
          await headerChannel.locator('svg').evaluate((el) => getComputedStyle(el).color),
        ).toBe(expectedColor);
      }

      // Check Instagram across all 4 locations via a local test-only channel override.
      const igPage = await context.newPage();
      await igPage.setViewportSize({ width: 1280, height: 800 });
      const base = buildCheckpoint('start');
      await seedDemo(
        igPage,
        {
          ...base,
          conversations: base.conversations.map((c) =>
            c.id === 'conversation-shapla' ? { ...c, channel: 'instagram' as const } : c,
          ),
        },
        'nusrat',
      );
      await igPage.goto('/admin/inbox');
      const expectedIg = await probeVarColor(igPage, '--channel-instagram');
      const expectedIgFaint = await probeVarBackground(igPage, '--channel-instagram', 35);
      const expectedIgActive = await probeVarBackground(igPage, '--channel-instagram', 100);
      const igTab = channelTab(igPage, 'Instagram');
      await expect(igTab.locator('[data-slot="channel-instagram-glyph"]')).toBeVisible();
      await expect(igPage.locator('svg.lucide-camera')).toHaveCount(0);
      const igUnderline = igTab.locator('[data-slot="channel-underline"]');
      await expect(igUnderline).toHaveCSS('background-color', expectedIgFaint);
      await igTab.click();
      await expect(igUnderline).toHaveCSS('background-color', expectedIgActive);
      const igRow = conversationList(igPage).getByRole('link').first();
      await expect(igRow.locator('[data-slot="channel-instagram-glyph"]')).toBeVisible();
      expect(
        await igRow
          .locator('[data-slot="avatar"]')
          .evaluate((el) => getComputedStyle(el).boxShadow),
      ).toContain(expectedIg);
      await expect(igRow.getByText('Instagram', { exact: true })).toHaveText('Instagram');
      expect(
        await igRow
          .getByText('Instagram', { exact: true })
          .locator('..')
          .evaluate((el) => getComputedStyle(el).color),
      ).toBe(expectedIg);
      await igRow.click();
      const igHeader = igPage.locator('h2#open-conversation + span');
      await expect(igHeader.locator('[data-slot="channel-instagram-glyph"]')).toBeVisible();
      await expect(igHeader.getByText('Instagram', { exact: true })).toHaveText('Instagram');
      expect(await igHeader.evaluate((el) => getComputedStyle(el).color)).toBe(expectedIg);
      await expect(igPage.locator('svg.lucide-camera')).toHaveCount(0);
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`renders Instagram custom glyph and Website amber colour cleanly in ${theme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        await page.setViewportSize({ width: 1280, height: 800 });
        const base = buildCheckpoint('start');
        await seedDemo(
          page,
          {
            ...base,
            conversations: base.conversations.map((c) =>
              c.id === 'conversation-shapla' ? { ...c, channel: 'instagram' as const } : c,
            ),
          },
          'nusrat',
        );
        await page.goto('/admin/inbox');

        const expectedIg = await probeVarColor(page, '--channel-instagram');
        const igTabGlyph = channelTab(page, 'Instagram').locator(
          '[data-slot="channel-instagram-glyph"]',
        );
        await expect(igTabGlyph).toBeVisible();
        expect(await igTabGlyph.evaluate((el) => getComputedStyle(el).color)).toBe(expectedIg);
        const tabGlyphBox = await igTabGlyph.boundingBox();
        expect(tabGlyphBox).not.toBeNull();
        if (tabGlyphBox) {
          expect(tabGlyphBox.width).toBeGreaterThanOrEqual(12);
          expect(tabGlyphBox.height).toBeGreaterThanOrEqual(12);
        }

        await channelTab(page, 'Instagram').click();
        const igRow = conversationList(page).getByRole('link').first();
        const igRowGlyph = igRow.locator('[data-slot="channel-instagram-glyph"]');
        await expect(igRowGlyph).toBeVisible();
        expect(await igRowGlyph.evaluate((el) => getComputedStyle(el).color)).toBe(expectedIg);
        const rowGlyphBox = await igRowGlyph.boundingBox();
        expect(rowGlyphBox).not.toBeNull();
        if (rowGlyphBox) {
          expect(rowGlyphBox.width).toBeGreaterThanOrEqual(12);
          expect(rowGlyphBox.height).toBeGreaterThanOrEqual(12);
        }

        await igRow.click();
        const igHeaderGlyph = page
          .locator('h2#open-conversation + span')
          .locator('[data-slot="channel-instagram-glyph"]');
        await expect(igHeaderGlyph).toBeVisible();
        expect(await igHeaderGlyph.evaluate((el) => getComputedStyle(el).color)).toBe(expectedIg);
        const headerGlyphBox = await igHeaderGlyph.boundingBox();
        expect(headerGlyphBox).not.toBeNull();
        if (headerGlyphBox) {
          expect(headerGlyphBox.width).toBeGreaterThanOrEqual(12);
          expect(headerGlyphBox.height).toBeGreaterThanOrEqual(12);
        }

        await expect(page.locator('svg.lucide-camera')).toHaveCount(0);
        await expectNoAxeViolations(page);
      });
    }

    test('Messenger list row distinguishes --channel-messenger label from --info Staff answering dot', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'start', { persona: 'nusrat' });
      await openInbox(page, 'Shapla Weaves');
      await takeoverSwitch(page).click();

      const messengerColor = await probeVarColor(page, '--channel-messenger');
      const infoBgColor = await probeVarBackground(page, '--info', 100);
      const infoColor = await probeVarColor(page, '--info');
      expect(messengerColor).not.toBe(infoColor);

      const shaplaRow = conversationList(page).getByRole('link', { name: /Shapla Weaves/ });
      const channelLabel = shaplaRow.getByText('Messenger', { exact: true });
      const staffLabel = shaplaRow.getByText('Staff answering', { exact: true });
      await expect(channelLabel).toHaveText('Messenger');
      await expect(staffLabel).toHaveText('Staff answering');

      expect(await channelLabel.locator('..').evaluate((el) => getComputedStyle(el).color)).toBe(
        messengerColor,
      );
      const stateDotBg = await staffLabel
        .locator('..')
        .locator('span[aria-hidden="true"]')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(stateDotBg).toBe(infoBgColor);
    });

    test('keeps channel colour off client heading, message bubbles, and Details panel (D)', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'start', { persona: 'nusrat' });
      await openInbox(page, 'Shapla Weaves');

      const messengerColor = await probeVarColor(page, '--channel-messenger');
      const foregroundColor = await probeVarColor(page, '--foreground');

      const heading = page.locator('h2#open-conversation');
      await expect(heading).toHaveText('Shapla Weaves');
      const headingStyles = await heading.evaluate((el) => {
        const s = getComputedStyle(el);
        return { color: s.color, borderBottomColor: s.borderBottomColor };
      });
      expect(headingStyles.color).toBe(foregroundColor);
      expect(headingStyles.color).not.toBe(messengerColor);
      expect(headingStyles.borderBottomColor).not.toBe(messengerColor);

      const bubbleStyles = await staffLog(page)
        .locator('li p')
        .evaluateAll((els) =>
          els.map((el) => {
            const s = getComputedStyle(el);
            return { color: s.color, bg: s.backgroundColor, border: s.borderColor };
          }),
        );
      expect(bubbleStyles.length).toBeGreaterThan(0);
      for (const b of bubbleStyles) {
        expect(b.color).not.toBe(messengerColor);
        expect(b.bg).not.toBe(messengerColor);
        expect(b.border).not.toBe(messengerColor);
      }

      const detailsChannel = page
        .getByRole('complementary', { name: 'About this conversation' })
        .locator('dd')
        .getByText('Messenger', { exact: true });
      await expect(detailsChannel).toHaveText('Messenger');
      const detailsColor = await detailsChannel.evaluate((el) => getComputedStyle(el).color);
      expect(detailsColor).toBe(foregroundColor);
      expect(detailsColor).not.toBe(messengerColor);
    });
  });

  test.describe('edge cases', () => {
    for (const theme of ['light', 'dark'] as const) {
      test(`all 5 tabs fit without underline border overlap or overflow in ${theme} theme at 1280px and 375px`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        await page.setViewportSize({ width: 1280, height: 800 });
        await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
        await page.goto('/admin/inbox');

        const tablist = page.getByRole('tablist', { name: 'Filter conversations by channel' });
        await expect(tablist.getByRole('tab')).toHaveCount(5);

        const verifyUnderlineGeometry = async () => {
          for (const chLabel of ['Website', 'WhatsApp', 'Messenger', 'Instagram'] as const) {
            const chTab = channelTab(page, chLabel);
            const chUnderline = chTab.locator('[data-slot="channel-underline"]');
            await expect(chUnderline).toBeVisible();
            const tabBox = await chTab.boundingBox();
            const uBox = await chUnderline.boundingBox();
            expect(tabBox).not.toBeNull();
            expect(uBox).not.toBeNull();
            if (tabBox && uBox) {
              expect(uBox.x).toBeGreaterThanOrEqual(tabBox.x + 1);
              expect(uBox.x + uBox.width).toBeLessThanOrEqual(tabBox.x + tabBox.width - 1 + 0.5);
              expect(uBox.y + uBox.height).toBeLessThanOrEqual(tabBox.y + tabBox.height - 1 + 0.5);
            }
          }
        };

        for (const labelText of ['All', 'Website', 'WhatsApp', 'Messenger', 'Instagram'] as const) {
          const tab = channelTab(page, labelText);
          await expect(tab).toBeVisible();
          await tab.click();
          await expect(tab).toHaveAttribute('aria-selected', 'true');

          const tabBox = await tab.boundingBox();
          const labelBox = await tab.getByText(labelText, { exact: true }).boundingBox();
          const badgeBox = await tab.locator('[data-slot="badge"]').boundingBox();
          expect(tabBox).not.toBeNull();
          expect(labelBox).not.toBeNull();
          expect(badgeBox).not.toBeNull();
          if (tabBox && labelBox && badgeBox) {
            expect(labelBox.x).toBeGreaterThanOrEqual(tabBox.x);
            expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(tabBox.x + tabBox.width + 0.5);
            expect(badgeBox.x).toBeGreaterThanOrEqual(tabBox.x);
            expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(tabBox.x + tabBox.width + 0.5);
          }

          const overflow = await tablist.evaluate((el) => el.scrollWidth - el.clientWidth);
          expect(overflow).toBeLessThanOrEqual(0);
          await verifyUnderlineGeometry();
        }

        // Mobile 375px check in same theme across all 5 tabs.
        await page.setViewportSize({ width: 375, height: 812 });
        for (const labelText of ['All', 'Website', 'WhatsApp', 'Messenger', 'Instagram'] as const) {
          await channelTab(page, labelText).click();
          await verifyUnderlineGeometry();
          expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
        }
      });

      test(`keyboard focus ring stays visible and separated on Website tab and list link in ${theme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        await page.setViewportSize({ width: 1280, height: 800 });
        await seedCheckpoint(page, 'results_in', { persona: 'nusrat' });
        await page.goto('/admin/inbox');

        const ringColor = await probeVarColor(page, '--ring');
        const allTab = channelTab(page, 'All');
        const websiteTab = channelTab(page, 'Website');

        await allTab.focus();
        await page.keyboard.press('ArrowRight');
        await expect(websiteTab).toBeFocused();
        await expect(websiteTab).toHaveAttribute('aria-selected', 'true');

        await expect(websiteTab).toHaveCSS('outline-style', 'solid');
        await expect(websiteTab).toHaveCSS('outline-width', '2px');
        await expect(websiteTab).toHaveCSS('outline-offset', '2px');
        await expect(websiteTab).toHaveCSS('outline-color', ringColor);

        // Inner underline & icon remain inside the pill border, clear of the 2px outer offset ring.
        const tabBox = await websiteTab.boundingBox();
        const uBox = await websiteTab.locator('[data-slot="channel-underline"]').boundingBox();
        const iconBox = await websiteTab.locator('svg').first().boundingBox();
        expect(tabBox).not.toBeNull();
        expect(uBox).not.toBeNull();
        expect(iconBox).not.toBeNull();
        if (tabBox && uBox && iconBox) {
          expect(uBox.y + uBox.height).toBeLessThanOrEqual(tabBox.y + tabBox.height - 1 + 0.5);
          expect(iconBox.x).toBeGreaterThanOrEqual(tabBox.x + 4);
        }

        await page.keyboard.press('Tab');
        const websiteLink = conversationList(page).getByRole('link', {
          name: /Kanchan Bake House/,
        });
        await expect(websiteLink).toBeFocused();
        await expect(websiteLink).toHaveCSS('outline-style', 'solid');
        await expect(websiteLink).toHaveCSS('outline-width', '2px');
        await expect(websiteLink).toHaveCSS('outline-offset', '2px');
        await expect(websiteLink).toHaveCSS('outline-color', ringColor);
      });
    }

    test('Theme toggle updates resolved --channel-* values across Light, Dark, and System', async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: 'dark' });
      await seedCheckpoint(page, 'start', { persona: 'nusrat' });
      await page.goto('/admin/inbox');

      const chooseTheme = (option: 'Light' | 'Dark' | 'System') =>
        page
          .locator('label')
          .filter({ has: page.getByRole('radio', { name: option }) })
          .click();

      await chooseTheme('Light');
      const lightColor = await probeVarColor(page, '--channel-messenger');

      await chooseTheme('Dark');
      const darkColor = await probeVarColor(page, '--channel-messenger');
      expect(darkColor).not.toBe(lightColor);

      await chooseTheme('System');
      const systemDarkColor = await probeVarColor(page, '--channel-messenger');
      expect(systemDarkColor).toBe(darkColor);
    });
  });

  test.describe('error cases', () => {
    test('empty Instagram tab renders neutral EmptyState without channel-coloured backgrounds', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedCheckpoint(page, 'start', { persona: 'tanvir' });
      await page.goto('/admin/inbox');

      const igColor = await probeVarColor(page, '--channel-instagram');
      const igFullBg = await probeVarBackground(page, '--channel-instagram', 100);
      const igFaintBg = await probeVarBackground(page, '--channel-instagram', 35);

      await channelTab(page, 'Instagram').click();
      const emptyHeading = page.getByText('No Instagram conversations yet');
      await expect(emptyHeading).toHaveText('No Instagram conversations yet');

      const emptyCardBg = await emptyHeading
        .locator('..')
        .locator('..')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(emptyCardBg).not.toBe(igColor);
      expect(emptyCardBg).not.toBe(igFullBg);
      expect(emptyCardBg).not.toBe(igFaintBg);
    });
  });
});
