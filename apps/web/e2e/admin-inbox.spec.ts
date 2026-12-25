import type { ConversationChannel, ConversationDto, Organisation } from '@alias/contracts';
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  adminNav,
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
} from './support';

// Staff Inbox (`/admin/inbox`): backed by real Conversations, Organisations, Campaigns, and Client
// Facts APIs. Most tests seed isolated organisations/conversations in PostgreSQL via API calls;
// layout-specific Channel colour and empty-list checks use deterministic route fixtures where fixed
// cross-channel counts are needed under 2-worker parallel execution.

const ORIGIN_HEADER = { origin: 'http://localhost:3100' };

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

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function seedClientConversation(
  browser: Browser,
  options: {
    orgName: string;
    channel?: ConversationChannel;
    clientMessages?: string[];
  },
): Promise<{
  orgId: string;
  orgName: string;
  conversationId: string;
  channel: ConversationChannel;
  clientEmail: string;
}> {
  const suffix = uniqueSuffix();
  const channel = options.channel ?? 'website';
  const clientEmail = `inbox-seed-${suffix}@e2e.alias.local`;
  const clientContext = await browser.newContext();
  const req = clientContext.request;

  try {
    const signUp = await req.post('/api/auth/sign-up/email', {
      headers: ORIGIN_HEADER,
      data: { name: `Client ${suffix}`, email: clientEmail, password: E2E_PASSWORD },
    });
    expect(signUp.ok(), `sign-up failed: ${signUp.status()}`).toBe(true);

    const orgRes = await req.post('/api/v1/organisations', {
      headers: ORIGIN_HEADER,
      data: { name: options.orgName },
    });
    expect(orgRes.status()).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: Organisation };

    const convRes = await req.post(`/api/v1/organisations/${organisation.id}/conversations`, {
      headers: ORIGIN_HEADER,
      data: { channel },
    });
    expect(convRes.status()).toBe(201);
    const { conversation } = (await convRes.json()) as { conversation: ConversationDto };

    for (const text of options.clientMessages ?? []) {
      const msgRes = await req.post(
        `/api/v1/organisations/${organisation.id}/conversations/${conversation.id}/messages`,
        {
          headers: ORIGIN_HEADER,
          data: { text, author: 'client' },
        },
      );
      expect(msgRes.status()).toBe(201);
    }

    return {
      orgId: organisation.id,
      orgName: organisation.name,
      conversationId: conversation.id,
      channel,
      clientEmail,
    };
  } finally {
    await clientContext.close();
  }
}

async function openConversation(page: Page, orgName: string) {
  await searchBox(page).fill(orgName);
  await conversationList(page)
    .getByRole('link', { name: new RegExp(orgName) })
    .click();
  await expect(page.getByRole('heading', { level: 2, name: orgName })).toBeVisible();
}

test.describe('happy paths', () => {
  test('full-page inbox hides admin nav and Return to dashboard restores it, even from a deep link', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Shapla Silk ${tag}`,
      channel: 'messenger',
      clientMessages: ['Looking for Eid campaign support.'],
    });

    await signInViaApi(page, 'nusrat');
    await page.goto(`/admin/inbox?conversation=${seeded.conversationId}`);
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(adminNav(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: seeded.orgName })).toBeVisible();

    await page.getByRole('link', { name: 'Return to dashboard' }).click();
    await expect(page).toHaveURL('/admin');
    await expect(pageHeading(page, 'Dashboard')).toBeVisible();
    await expect(adminNav(page)).toBeVisible();
  });

  test('no auto-selection, channel tabs combine with search, and per-staff read tracking persists independently', async ({
    page,
    browser,
  }) => {
    const tag = `Batch-${uniqueSuffix()}`;
    const web = await seedClientConversation(browser, {
      orgName: `${tag} Web`,
      channel: 'website',
      clientMessages: ['Website hello'],
    });
    const wa = await seedClientConversation(browser, {
      orgName: `${tag} WA`,
      channel: 'whatsapp',
      clientMessages: ['WhatsApp hello'],
    });
    const msg = await seedClientConversation(browser, {
      orgName: `${tag} Msg`,
      channel: 'messenger',
      clientMessages: ['Messenger hello'],
    });
    const ig = await seedClientConversation(browser, {
      orgName: `${tag} IG`,
      channel: 'instagram',
      clientMessages: ['Instagram hello'],
    });

    await signInViaApi(page, 'nusrat');
    await page.goto('/admin/inbox');

    await expect(page.getByText('No conversation selected')).toBeVisible();
    await expect(conversationList(page).locator('[aria-current="true"]')).toHaveCount(0);

    // Search narrows the shared DB list to this test's 4 newest-first rows.
    await searchBox(page).fill(tag);
    await expect(conversationList(page).getByRole('link')).toHaveCount(4);
    await expect(conversationList(page).getByRole('link').nth(0)).toContainText(ig.orgName);
    await expect(conversationList(page).getByRole('link').nth(1)).toContainText(msg.orgName);
    await expect(conversationList(page).getByRole('link').nth(2)).toContainText(wa.orgName);
    await expect(conversationList(page).getByRole('link').nth(3)).toContainText(web.orgName);

    // Channel tabs filter the searched subset cleanly.
    await channelTab(page, 'Website').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(web.orgName);

    await channelTab(page, 'WhatsApp').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(wa.orgName);

    await channelTab(page, 'Messenger').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(msg.orgName);

    await channelTab(page, 'Instagram').click();
    await expect(conversationList(page).getByRole('link')).toHaveCount(1);
    await expect(conversationList(page).getByRole('link').first()).toContainText(ig.orgName);

    // Opening Instagram conversation marks it read for Nusrat only across reload.
    const igRow = conversationList(page).getByRole('link', { name: new RegExp(ig.orgName) });
    await expect(igRow.getByText('Unread')).toHaveCount(1);
    await igRow.click();
    await expect(page.getByRole('heading', { level: 2, name: ig.orgName })).toBeVisible();
    await expect(igRow.getByText('Unread')).toHaveCount(0);

    await page.reload();
    await searchBox(page).fill(tag);
    await expect(
      conversationList(page)
        .getByRole('link', { name: new RegExp(ig.orgName) })
        .getByText('Unread'),
    ).toHaveCount(0);

    // Unread filter hides the read Instagram row while still listing the remaining 3 unread rows.
    await unreadToggle(page).click();
    await expect(unreadToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(conversationList(page).getByRole('link')).toHaveCount(3);
    await expect(
      conversationList(page).getByRole('link', { name: new RegExp(ig.orgName) }),
    ).toHaveCount(0);

    // Tanvir in an isolated browser context still sees the Instagram conversation as unread.
    const tanvirContext = await browser.newContext();
    try {
      const tanvir = await tanvirContext.newPage();
      await signInViaApi(tanvir, 'tanvir');
      await tanvir.goto('/admin/inbox');
      await searchBox(tanvir).fill(tag);
      await expect(
        conversationList(tanvir)
          .getByRole('link', { name: new RegExp(ig.orgName) })
          .getByText('Unread'),
      ).toHaveCount(1);
    } finally {
      await tanvirContext.close();
    }
  });

  test('takeover, staff reply, Details quick links, and hand back persist in PostgreSQL', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Bake House ${tag}`,
      channel: 'website',
      clientMessages: ['Can we promote custom cakes this week?'],
    });

    await signInViaApi(page, 'tanvir');
    await page.goto('/admin/inbox');
    await openConversation(page, seeded.orgName);

    // Composer is disabled until staff take over.
    await expect(takeoverSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(replyBox(page)).toBeDisabled();
    await expect(page.getByText('Take over the conversation to reply.')).toBeVisible();

    // Details tab quick link opens the client record.
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await expect(panel.getByRole('link', { name: 'Open client' })).toHaveAttribute(
      'href',
      `/admin/clients/${seeded.orgId}`,
    );

    // Take over -> system notice + enabled composer -> send reply -> persists on reload.
    await takeoverSwitch(page).click();
    await expect(takeoverSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect(
      staffLog(page).getByText('Tanvir Hasan from Alias took over the conversation'),
    ).toBeVisible();
    await expect(replyBox(page)).toBeEnabled();

    const beforeCount = await staffLog(page).getByRole('listitem').count();
    expect(beforeCount).toBeGreaterThan(0);

    await replyBox(page).fill('We have picked up your cake brief details.');
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(staffLog(page).getByRole('listitem')).toHaveCount(beforeCount + 1);
    await expect(staffLog(page).locator('[data-author="staff"]').last()).toContainText(
      'We have picked up your cake brief details.',
    );

    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: seeded.orgName })).toBeVisible();
    await expect(staffLog(page).locator('[data-author="staff"]').last()).toContainText(
      'We have picked up your cake brief details.',
    );

    // Hand back -> returns conversation to AI and disables composer again.
    await takeoverSwitch(page).click();
    await expect(takeoverSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(
      staffLog(page).getByText('Tanvir Hasan handed the conversation back to the AI'),
    ).toBeVisible();
    await expect(replyBox(page)).toBeDisabled();
  });

  test('Campaign brief tab supports inline fact edit (syncing to Client facts) and Ask client prefill/append', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Catering ${tag}`,
      channel: 'website',
      clientMessages: ['Hello from catering!'],
    });

    await signInViaApi(page, 'tanvir');
    await page.goto('/admin/inbox');
    await openConversation(page, seeded.orgName);

    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    const briefPanel = panel.getByRole('tabpanel', { name: 'Campaign brief' });

    await expect(briefPanel.getByText('0 of 20 provided')).toHaveText('0 of 20 provided');
    await expect(briefPanel.getByText('0%')).toHaveText('0%');
    await expect(briefPanel.getByText('0/6')).toHaveText('0/6');
    await expect(
      briefPanel.getByRole('button', { name: 'Take over to ask' }).first(),
    ).toBeDisabled();

    // Open Edit Website and cancel: value remains Missing and focus returns to Edit Website.
    const editWebsite = briefPanel.getByRole('button', { name: 'Edit Website' });
    await editWebsite.click();
    const websiteInput = briefPanel.getByRole('textbox', { name: 'Value for Website' });
    await expect(websiteInput).toBeFocused();
    await websiteInput.fill('https://discarded.example');
    await briefPanel.getByRole('button', { name: 'Cancel' }).click();
    await expect(editWebsite).toBeFocused();
    await expect(briefPanel.getByText('0 of 20 provided')).toHaveText('0 of 20 provided');

    // Reopen and Save via Enter key; focus moves to the captured value (<dd>).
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
    await expect(briefPanel.getByRole('button', { name: 'Edit Website' })).toBeVisible();
    await expect(briefPanel.getByText('1 of 20 provided')).toHaveText('1 of 20 provided');
    await expect(briefPanel.getByText('5%')).toHaveText('5%');

    // Edit list (Colors) and money (Budget Status) fields.
    await briefPanel.getByRole('button', { name: 'Edit Colors' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Colors' }).fill('Crimson, Gold');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    const colorsRow = briefPanel.locator('dl > div').filter({
      has: page.locator('dt > span').filter({ hasText: 'Colors' }),
    });
    await expect(colorsRow.locator('dd li').nth(0)).toHaveText('Crimson');
    await expect(colorsRow.locator('dd li').nth(1)).toHaveText('Gold');

    await briefPanel.getByRole('button', { name: 'Edit Budget Status' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Budget Status' }).fill('25000');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    const budgetRow = briefPanel.locator('dl > div').filter({
      has: page.locator('dt > span').filter({ hasText: 'Budget Status' }),
    });
    await expect(budgetRow.locator('dd')).toHaveText('৳25,000.00');
    await expect(briefPanel.getByText('3 of 20 provided')).toHaveText('3 of 20 provided');

    // A saved fact opens with its value: Cancel keeps it, Save replaces it.
    await briefPanel.getByRole('button', { name: 'Edit Colors' }).click();
    const savedColors = briefPanel.getByRole('textbox', { name: 'Value for Colors' });
    await expect(savedColors).toHaveValue('Crimson, Gold');
    await savedColors.fill('Blue');
    await briefPanel.getByRole('button', { name: 'Cancel' }).click();
    await expect(briefPanel.getByRole('button', { name: 'Edit Colors' })).toBeFocused();
    await expect(colorsRow.locator('dd li')).toHaveText(['Crimson', 'Gold']);

    await briefPanel.getByRole('button', { name: 'Edit Budget Status' }).click();
    const savedBudget = briefPanel.getByRole('textbox', { name: 'Value for Budget Status' });
    await expect(savedBudget).toHaveValue('25000');
    await savedBudget.fill('20000');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(budgetRow.locator('dd')).toHaveText('৳20,000.00');
    await expect(budgetRow.locator('dd')).toBeFocused();

    await expect(briefPanel.getByText('15%')).toHaveText('15%');
    await expect(briefPanel.getByText('1/6')).toHaveText('1/6');

    // Reload verifies persistence in PostgreSQL.
    await page.reload();
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    await expect(briefPanel.getByText('3 of 20 provided')).toHaveText('3 of 20 provided');
    await expect(websiteRow.locator('dd')).toHaveText('https://kanchan.example');

    // Syncs cleanly to /admin/clients/[id] -> Client facts tab (3 of 45 provided).
    await page.goto(`/admin/clients/${seeded.orgId}`);
    await page.getByRole('tab', { name: 'Client facts' }).click();
    await expect(page.getByText('3 of 45 provided')).toBeVisible();
    await expect(page.getByText('https://kanchan.example')).toBeVisible();

    // Return via Ask in chat, take over, and verify Ask client prefill + append without sending.
    await page.getByRole('link', { name: 'Ask in chat' }).click();
    await expect(page.getByRole('heading', { level: 2, name: seeded.orgName })).toBeVisible();
    await takeoverSwitch(page).click();
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();

    await briefPanel.getByRole('button', { name: 'Ask client about Product Name' }).click();
    await expect(replyBox(page)).toHaveValue(
      'Which specific product or service should we focus on for this campaign?',
    );
    await expect(replyBox(page)).toBeFocused();

    await briefPanel.getByRole('button', { name: 'Ask client about Duration' }).click();
    await expect(replyBox(page)).toHaveValue(
      'Which specific product or service should we focus on for this campaign?\n\nHow many days or weeks would you like this campaign to run?',
    );
  });

  test('Suggestions tab derives empty, ai_answering, reply_needed, awaiting_client, and multi-staff gating', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Suggestions ${tag}`,
      channel: 'website',
    });

    await signInViaApi(page, 'nusrat');
    await page.goto(`/admin/inbox?conversation=${seeded.conversationId}`);

    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Suggestions' }).click();
    const sugPanel = panel.getByRole('tabpanel', { name: 'Suggestions' });

    // Rule (a): zero client messages -> empty state with badge & disclaimer, no take-over note.
    await expect(sugPanel.getByText('Demo suggestions')).toBeVisible();
    await expect(
      sugPanel.getByText(
        'Scripted demo templates based on conversation state, not generated by AI.',
      ),
    ).toBeVisible();
    await expect(sugPanel.getByText('Suggestions appear when the client writes.')).toBeVisible();
    await expect(sugPanel.getByRole('button', { name: 'Use in reply' })).toHaveCount(0);
    await expect(sugPanel.getByText('Take over to reply')).toHaveCount(0);

    // Client writes a message from an isolated client session -> Rule (c): AI answering.
    const clientContext = await browser.newContext();
    try {
      const clientSignIn = await clientContext.request.post('/api/auth/sign-in/email', {
        headers: ORIGIN_HEADER,
        data: { email: seeded.clientEmail, password: E2E_PASSWORD },
      });
      expect(clientSignIn.ok()).toBe(true);
      const clientMsgRes = await clientContext.request.post(
        `/api/v1/organisations/${seeded.orgId}/conversations/${seeded.conversationId}/messages`,
        {
          headers: ORIGIN_HEADER,
          data: { text: 'Need help setting up ads for next Friday.', author: 'client' },
        },
      );
      expect(clientMsgRes.status()).toBe(201);
    } finally {
      await clientContext.close();
    }

    await page.reload();
    await panel.getByRole('tab', { name: 'Suggestions' }).click();
    await expect(
      sugPanel.getByText('Alias AI is answering this conversation. Take over to reply.'),
    ).toBeVisible();
    await expect(sugPanel.getByRole('heading', { name: 'Follow-up options (3)' })).toBeVisible();
    const disabledBtns = sugPanel.getByRole('button', { name: 'Use in reply' });
    await expect(disabledBtns).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      await expect(disabledBtns.nth(i)).toBeDisabled();
      await expect(disabledBtns.nth(i)).toHaveAccessibleDescription('Take over to reply');
    }

    // Nusrat takes over -> Rule (d): Suggested replies (3), Use in reply prefills without sending.
    await takeoverSwitch(page).click();
    await expect(sugPanel.getByRole('heading', { name: 'Suggested replies (3)' })).toBeVisible();
    const beforeItems = await staffLog(page).getByRole('listitem').count();
    await sugPanel.getByRole('button', { name: 'Use in reply' }).first().click();
    await expect(replyBox(page)).toHaveValue(
      `Thank you for your message regarding ${seeded.orgName}. I am reviewing these details with our team now — could you share any preferred timeline or key goal we should keep in mind for your next step?`,
    );
    await expect(staffLog(page).getByRole('listitem')).toHaveCount(beforeItems);

    await page.getByRole('button', { name: 'Send' }).click();
    await expect(sugPanel.getByText('Awaiting client response')).toBeVisible();
    await expect(sugPanel.getByText('You have answered the latest client message.')).toBeVisible();

    // Multi-staff gating: Tanvir opens the same conversation held by Nusrat Jahan in an isolated context.
    const tanvirContext = await browser.newContext();
    try {
      const tanvir = await tanvirContext.newPage();
      await signInViaApi(tanvir, 'tanvir');
      await tanvir.goto(`/admin/inbox?conversation=${seeded.conversationId}`);
      await expect(tanvir.getByText('Nusrat Jahan is answering', { exact: true })).toBeVisible();
      await expect(replyBox(tanvir)).toBeDisabled();
      await expect(tanvir.getByText('Nusrat Jahan is answering this conversation.')).toBeVisible();

      const tanvirPanel = tanvir.getByRole('complementary', { name: 'About this conversation' });
      await tanvirPanel.getByRole('tab', { name: 'Suggestions' }).click();
      const tanvirSugBtns = tanvirPanel
        .getByRole('tabpanel', { name: 'Suggestions' })
        .getByRole('button', { name: 'Use in reply' });
      await expect(tanvirSugBtns).toHaveCount(3);
      for (let i = 0; i < 3; i += 1) {
        await expect(tanvirSugBtns.nth(i)).toBeDisabled();
        await expect(tanvirSugBtns.nth(i)).toHaveAccessibleDescription('Nusrat Jahan is answering');
      }

      // Tanvir can still edit ClientFacts on Campaign brief even when Nusrat holds takeover.
      await tanvirPanel.getByRole('tab', { name: 'Campaign brief' }).click();
      const tanvirBrief = tanvirPanel.getByRole('tabpanel', { name: 'Campaign brief' });
      await expect(
        tanvirBrief.getByRole('button', { name: 'Nusrat Jahan is answering' }).first(),
      ).toBeDisabled();
      await tanvirBrief.getByRole('button', { name: 'Edit Product Name' }).click();
      await tanvirBrief
        .getByRole('textbox', { name: 'Value for Product Name' })
        .fill('Handloom Shawl');
      await tanvirBrief.getByRole('button', { name: 'Save' }).click();
      await expect(tanvirBrief.getByText('Handloom Shawl')).toBeVisible();
    } finally {
      await tanvirContext.close();
    }
  });
});

test.describe('edge and error cases', () => {
  test('an unknown ?conversation= shows No conversation selected without falling back', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    await seedClientConversation(browser, { orgName: `Fallback Check ${tag}` });

    await signInViaApi(page, 'nusrat');
    await page.goto('/admin/inbox?conversation=99999999-9999-4999-8999-999999999999');
    await expect(page.getByText('No conversation selected')).toBeVisible();
  });

  test('at 375px mobile shows list-only initially, Ask client closes Sheet without horizontal overflow', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Mobile Sheet ${tag}`,
      channel: 'whatsapp',
      clientMessages: ['Hello from mobile test!'],
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await signInViaApi(page, 'tanvir');
    await page.goto('/admin/inbox');

    await searchBox(page).fill(seeded.orgName);
    await expect(conversationList(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await conversationList(page)
      .getByRole('link', { name: new RegExp(seeded.orgName) })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: seeded.orgName })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await takeoverSwitch(page).click();
    await page.getByRole('button', { name: 'Conversation details' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await sheet.getByRole('tab', { name: 'Campaign brief' }).click();
    await sheet.getByRole('button', { name: 'Ask client about Website' }).click();

    await expect(sheet).toHaveCount(0);
    await expect(replyBox(page)).toHaveValue(
      'Do you have a website, Facebook page link, or storefront we should link to in the ads?',
    );
    await expect(replyBox(page)).toBeFocused();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('inline edit rejects blank text, empty list, and invalid or negative BDT values', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Validation ${tag}`,
    });

    await signInViaApi(page, 'tanvir');
    await page.goto(`/admin/inbox?conversation=${seeded.conversationId}`);
    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    const briefPanel = panel.getByRole('tabpanel', { name: 'Campaign brief' });

    await briefPanel.getByRole('button', { name: 'Edit Website' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Website' }).fill('   ');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText('Enter a value before saving.');

    await briefPanel.getByRole('button', { name: 'Edit Colors' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Colors' }).fill(', ,');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText(
      'Enter at least one comma-separated item.',
    );

    await briefPanel.getByRole('button', { name: 'Edit Budget Status' }).click();
    await briefPanel.getByRole('textbox', { name: 'Value for Budget Status' }).fill('-500');
    await briefPanel.getByRole('button', { name: 'Save' }).click();
    await expect(briefPanel.getByRole('alert')).toHaveText(
      'Enter a valid non-negative BDT amount.',
    );
  });

  test('API errors on list, send, and PATCH client-facts keep drafts intact, and clients are forbidden', async ({
    page,
    browser,
  }) => {
    const tag = uniqueSuffix();
    const seeded = await seedClientConversation(browser, {
      orgName: `Error Handling ${tag}`,
    });

    // Client user cannot read /api/v1/conversations or open /admin/inbox.
    await signInViaApi(page, 'farzana');
    const forbiddenApi = await page.request.get('/api/v1/conversations');
    expect(forbiddenApi.status()).toBe(403);
    await page.goto('/admin/inbox');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();

    // Staff list error -> Retry succeeds.
    await signInViaApi(page, 'nusrat');
    let failList = true;
    await page.route('**/api/v1/conversations?*', async (route) => {
      if (failList) {
        failList = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'List error' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`/admin/inbox?conversation=${seeded.conversationId}`);
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 2, name: seeded.orgName })).toBeVisible();

    // 500 on send retains unsent draft text.
    await takeoverSwitch(page).click();
    await page.route(
      `**/api/v1/organisations/${seeded.orgId}/conversations/${seeded.conversationId}/messages`,
      async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Send failed' } }),
          });
          return;
        }
        await route.continue();
      },
    );

    await replyBox(page).fill('Unsent draft preserved');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText("Your reply wasn't sent. Please try again.")).toBeVisible();
    await expect(replyBox(page)).toHaveValue('Unsent draft preserved');

    // 500 on PATCH client-facts shows inline error without losing input.
    await page.route(`**/api/v1/organisations/${seeded.orgId}/client-facts`, async (route) => {
      if (route.request().method() === 'PATCH') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Patch failed' } }),
        });
        return;
      }
      await route.continue();
    });

    const panel = page.getByRole('complementary', { name: 'About this conversation' });
    await panel.getByRole('tab', { name: 'Campaign brief' }).click();
    await panel.getByRole('button', { name: 'Edit Website' }).click();
    await panel.getByRole('textbox', { name: 'Value for Website' }).fill('https://retry.example');
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel.getByRole('alert')).toHaveText(
      "We couldn't save that fact. Please try again.",
    );
    await expect(panel.getByRole('textbox', { name: 'Value for Website' })).toHaveValue(
      'https://retry.example',
    );
  });

  test('no conversations at all shows the empty state cleanly', async ({ page }) => {
    await signInViaApi(page, 'tanvir');
    await page.route('**/api/v1/conversations?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [],
          pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
        }),
      });
    });

    await page.goto('/admin/inbox');
    await expect(page.getByText('No conversations yet')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page, browser }) => {
      const tag = uniqueSuffix();
      const seeded = await seedClientConversation(browser, {
        orgName: `Axe Inbox ${tag}`,
        channel: 'website',
        clientMessages: ['Checking accessibility cleanly.'],
      });
      await page.emulateMedia({ colorScheme: theme });
      await signInViaApi(page, 'nusrat');
      await page.goto(`/admin/inbox?conversation=${seeded.conversationId}`);
      await expect(page.getByRole('heading', { level: 2, name: seeded.orgName })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('Channel colours', () => {
  const MOCK_ORGS: readonly [Organisation, Organisation, Organisation, Organisation] = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      name: 'Alpha Web',
      createdByUserId: '11111111-1111-4111-8111-111111111111',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
      name: 'Beta WhatsApp',
      createdByUserId: '11111111-1111-4111-8111-111111111111',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
      name: 'Gamma Messenger',
      createdByUserId: '11111111-1111-4111-8111-111111111111',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
      name: 'Delta Instagram',
      createdByUserId: '11111111-1111-4111-8111-111111111111',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    },
  ];

  async function mockFourChannels(page: Page, includeInstagram = true) {
    const [orgWeb, orgWa, orgMsg, orgIg] = MOCK_ORGS;
    const items = [
      {
        conversation: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
          organisationId: orgWeb.id,
          channel: 'website' as const,
          state: 'ai_handling' as const,
          handlerUserId: null,
          lastMessageAt: '2026-12-20T10:00:00.000Z',
          createdAt: '2026-12-20T08:00:00.000Z',
          updatedAt: '2026-12-20T10:00:00.000Z',
        },
        latestMessage: {
          id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
          organisationId: orgWeb.id,
          conversationId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
          author: 'client' as const,
          staffUserId: null,
          text: 'Web msg',
          quickReplies: [],
          sentAt: '2026-12-20T10:00:00.000Z',
        },
        unread: true,
      },
      {
        conversation: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
          organisationId: orgWa.id,
          channel: 'whatsapp' as const,
          state: 'ai_handling' as const,
          handlerUserId: null,
          lastMessageAt: '2026-12-20T09:50:00.000Z',
          createdAt: '2026-12-20T08:00:00.000Z',
          updatedAt: '2026-12-20T09:50:00.000Z',
        },
        latestMessage: null,
        unread: false,
      },
      {
        conversation: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
          organisationId: orgMsg.id,
          channel: 'messenger' as const,
          state: 'staff_handling' as const,
          handlerUserId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
          lastMessageAt: '2026-12-20T09:40:00.000Z',
          createdAt: '2026-12-20T08:00:00.000Z',
          updatedAt: '2026-12-20T09:40:00.000Z',
        },
        latestMessage: null,
        unread: false,
      },
      ...(includeInstagram
        ? [
            {
              conversation: {
                id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4',
                organisationId: orgIg.id,
                channel: 'instagram' as const,
                state: 'ai_handling' as const,
                handlerUserId: null,
                lastMessageAt: '2026-12-20T09:30:00.000Z',
                createdAt: '2026-12-20T08:00:00.000Z',
                updatedAt: '2026-12-20T09:30:00.000Z',
              },
              latestMessage: null,
              unread: false,
            },
          ]
        : []),
    ];

    await page.route('**/api/v1/conversations?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items,
          pagination: { page: 1, limit: 100, total: items.length, totalPages: 1 },
        }),
      });
    });

    await page.route('**/api/v1/organisations?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: MOCK_ORGS,
          pagination: { page: 1, limit: 100, total: MOCK_ORGS.length, totalPages: 1 },
        }),
      });
    });

    for (const item of items) {
      await page.route(
        `**/api/v1/organisations/${item.conversation.organisationId}/conversations/${item.conversation.id}*`,
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              conversation: item.conversation,
              messages: item.latestMessage ? [item.latestMessage] : [],
            }),
          });
        },
      );
      await page.route(
        `**/api/v1/organisations/${item.conversation.organisationId}/campaigns*`,
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              items: [],
              pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
            }),
          });
        },
      );
      await page.route(
        `**/api/v1/organisations/${item.conversation.organisationId}/client-facts`,
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              clientFacts: {
                organisationId: item.conversation.organisationId,
                companyName: null,
                industry: null,
                website: null,
                businessDescription: null,
                businessLocation: null,
                productName: null,
                category: null,
                retailPrice: null,
                description: null,
                uniqueSellingProposition: null,
                primaryOffer: null,
                secondaryOffer: null,
                keyFeatures: [],
                mainBenefits: [],
                primaryObjective: null,
                desiredResult: null,
                secondaryObjectives: [],
                keyPerformanceIndicators: [],
                ageRange: null,
                gender: null,
                location: null,
                audienceDescription: null,
                demographics: null,
                customerPainPoints: [],
                totalBudget: null,
                currency: null,
                budgetType: null,
                flexibility: null,
                targetDuration: null,
                launchReadiness: null,
                expectedLaunchDate: null,
                importantDeadlines: [],
                brandVoice: null,
                brandPersonality: null,
                brandPositioning: null,
                brandGuidelines: null,
                brandColors: [],
                visualStyle: null,
                preferredPlatforms: [],
                competitorNames: [],
                contentTypes: [],
                previousExperience: null,
                otherClientPreferences: null,
                courierPartner: null,
                responseTime: null,
              },
              createdAt: null,
              updatedAt: null,
            }),
          });
        },
      );
    }
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`all 5 channel tabs resolve --channel-* accents without overflow in ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await signInViaApi(page, 'nusrat');
      await mockFourChannels(page, true);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/admin/inbox');

      // Custom Instagram glyph SVG is used across tab, row, and chat header.
      await expect(
        channelTab(page, 'Instagram').locator('svg[data-slot="channel-instagram-glyph"]'),
      ).toHaveCount(1);

      const deltaRow = conversationList(page).getByRole('link', { name: /Delta Instagram/ });
      await expect(deltaRow.locator('svg[data-slot="channel-instagram-glyph"]')).toHaveCount(1);
      await deltaRow.click();
      await expect(page.getByRole('heading', { level: 2, name: 'Delta Instagram' })).toBeVisible();

      const headerSvg = page.locator('section h2#open-conversation + span svg');
      await expect(headerSvg).toHaveAttribute('data-slot', 'channel-instagram-glyph');

      // Messenger row uses different colours from the --info staff-answering dot.
      const gammaRow = conversationList(page).getByRole('link', { name: /Gamma Messenger/ });
      const colours = await gammaRow.evaluate((el) => {
        const iconLabel = el.querySelector('span.text-channel-messenger');
        const staffDot = el.querySelector('span.bg-info');
        return {
          labelColor: iconLabel ? getComputedStyle(iconLabel).color : '',
          dotBg: staffDot ? getComputedStyle(staffDot).backgroundColor : '',
        };
      });
      expect(colours.labelColor).not.toBe('');
      expect(colours.dotBg).not.toBe('');
      expect(colours.labelColor).not.toBe(colours.dotBg);

      // Zero tablist horizontal overflow at 1280px and 375px across all 5 tabs.
      const tablist = page.getByRole('tablist', { name: 'Filter conversations by channel' });
      for (const tabName of ['All', 'Website', 'WhatsApp', 'Messenger', 'Instagram']) {
        await channelTab(page, tabName).click();
        const fits = await tablist.evaluate((el) => el.scrollWidth <= el.clientWidth);
        expect(fits).toBe(true);
      }

      await page.setViewportSize({ width: 375, height: 812 });
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test('empty Instagram tab renders neutral EmptyState without channel-coloured backgrounds', async ({
    page,
  }) => {
    await signInViaApi(page, 'nusrat');
    await mockFourChannels(page, false);
    await page.goto('/admin/inbox');
    await channelTab(page, 'Instagram').click();
    await expect(page.getByText('No Instagram conversations yet')).toBeVisible();
    await expect(page.locator('nav [class*="bg-channel-"]')).toHaveCount(0);
  });
});
