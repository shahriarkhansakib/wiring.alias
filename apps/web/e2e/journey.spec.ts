import { expect, type Page, test } from '@playwright/test';
import {
  adminNav,
  DEMO_STORAGE_KEY,
  ORGANISATIONS,
  pageHeading,
  SESSION_STORAGE_KEY,
  seedCheckpoint,
  waitForDemoReady,
} from './support';

// THE WHOLE-WORKFLOW TEST (skeleton D, #14): the skeleton's definition of done. One tab, from
// `start` to `results_in`, using only the UI. A visitor chats and becomes Farzana at the email
// step; after that every change of persona goes through the demo toolbar's **View as**, and the
// 14 days of the campaign pass with its **Skip to results**. Delays are off (`seedCheckpoint`).
// B1 (#11), C (#13) and B2 (#12) built it up to Connect Meta; D adds the studio, publishing and
// the results.

/** View as: signs this tab in as the persona and waits for their home. */
async function viewAs(page: Page, name: string, home: '/app' | '/admin') {
  await waitForDemoReady(page);
  await page.getByRole('combobox', { name: 'View as' }).click();
  await page.getByRole('option', { name }).click();
  await expect(page).toHaveURL(home);
}

const asFarzana = (page: Page) => viewAs(page, 'Client', '/app');
const asTanvir = (page: Page) => viewAs(page, 'Operator', '/admin');

/** Opens an admin screen from the sidebar. */
async function openAdmin(page: Page, link: string, heading: string) {
  await adminNav(page).getByRole('link', { name: link, exact: true }).click();
  await expect(pageHeading(page, heading)).toBeVisible();
}

const RECOMMENDATION = 'Stories ৳12,000, Facebook Feed ৳11,000, Instagram Feed ৳7,000';
const tile = (page: Page, label: string) =>
  page.getByRole('term').filter({ hasText: label }).locator('xpath=following-sibling::dd[1]');

/** The client approves the open brief, plan or creatives through its confirm dialog: then Home. */
async function clientApprove(page: Page, button: string, confirm: string) {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: confirm }).click();
  await expect(page).toHaveURL('/app');
}

/** Staff approve the open brief, plan or creatives through the confirm dialog. */
async function staffApprove(page: Page, done: string) {
  await page.getByRole('button', { name: 'Send to client' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
  // One tab for every persona: an earlier toast with the same text (brief v1) may still be up.
  await expect(page.getByText(done).last()).toBeVisible();
}

/** Picks a quick reply and waits for the AI's next message. */
async function answer(page: Page, reply: string) {
  const aiMessages = page.getByRole('log').locator('[data-author="ai"]');
  const button = page
    .getByRole('list', { name: 'Suggested answers' })
    .getByRole('button', { name: reply });
  // The button shows only once the question is on screen, so the count below is real.
  await expect(button).toBeVisible();
  const asked = await aiMessages.count();
  await button.click();
  await expect(aiMessages).toHaveCount(asked + 1);
}

test.describe('happy paths', () => {
  test('the whole workflow: landing → intake → brief → plan → creatives → Meta → publish → results', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start');

    // 1. A visitor: the landing page, Start a free chat, the intake with quick replies.
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Start a free chat' }).click();
    await expect(pageHeading(page, 'Chat with Alias')).toBeVisible();
    await answer(page, 'Custom cakes');
    await answer(page, 'More orders through Facebook and Instagram messages');
    await answer(page, 'Dhanmondi, Mohammadpur and Lalmatia');
    await answer(page, '৳30,000 for 14 days');

    //    The email step: any email creates the account, signed in as Farzana (the map).
    await page.getByRole('textbox', { name: 'Your email' }).fill('new.client@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL('/app/chat');
    await expect(page.getByRole('log')).toContainText('Your brief is with the Alias team');
    const session = await page.evaluate(
      (key) => JSON.parse(window.sessionStorage.getItem(key) ?? 'null'),
      SESSION_STORAGE_KEY,
    );
    expect(session).toEqual({
      personaId: 'persona-farzana',
      selectedOrganisationId: ORGANISATIONS.kanchanBakeHouse,
    });

    //    Home: the brief is being prepared, the stage badge is Brief; brief v1 waits for staff (D8).
    await page.getByRole('link', { name: 'Return to home' }).click();
    await expect(
      page.getByRole('heading', { name: 'The Alias team is preparing your brief' }),
    ).toBeVisible();
    await expect(page.getByTestId('current-stage-badge')).toContainText('Brief');
    const saved = await page.evaluate(
      (key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'),
      DEMO_STORAGE_KEY,
    );
    const run = saved.runs.find(
      (candidate: { organisationId: string }) =>
        candidate.organisationId === ORGANISATIONS.kanchanBakeHouse,
    );
    expect(run).toMatchObject({ number: 1, stage: 'brief' });
    expect(saved.briefs.filter((brief: { runId: string }) => brief.runId === run.id)).toEqual([
      expect.objectContaining({ version: 1, status: 'staff_review' }),
    ]);

    // 2. Tanvir opens Kanchan Bake House brief v1 from the inbox and sends it to the client.
    await asTanvir(page);
    await openAdmin(page, 'Inbox', 'Inbox');
    await page.getByRole('link', { name: /Kanchan Bake House/ }).click();
    await page.getByRole('link', { name: 'Open brief v1' }).click();
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
    await staffApprove(page, 'Brief sent to the client.');

    // 3. Farzana requests changes (D6); Tanvir approves v2, with her comment; she approves v2.
    await asFarzana(page);
    await page.getByRole('link', { name: 'Review your brief' }).click();
    await page.getByRole('button', { name: 'Request changes' }).click();
    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: 'What would you like changed?' })
      .fill('Add cookie boxes for Eid gifts');
    await page.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText('The Alias team is preparing this')).toBeVisible();

    await asTanvir(page);
    await openAdmin(page, 'Inbox', 'Inbox');
    await page.getByRole('link', { name: /Kanchan Bake House/ }).click();
    await page.getByRole('link', { name: 'Open brief v2' }).click();
    await expect(page.getByText('Version 2 of 2')).toBeVisible();
    await expect(page.getByText('Add cookie boxes for Eid gifts')).toBeVisible();
    await staffApprove(page, 'Brief sent to the client.');

    await asFarzana(page);
    await page.getByRole('link', { name: 'Review your brief' }).click();
    await expect(page.getByText('Version 2 · Version 1: changes requested')).toBeVisible();
    await clientApprove(page, 'Approve', 'Approve brief');
    await expect(
      page.getByRole('heading', { name: 'The Alias team is preparing your budget plan' }),
    ).toBeVisible();

    // 4. Tanvir generates and approves the plan; Farzana approves it.
    await asTanvir(page);
    await openAdmin(page, 'Planner', 'Budget planner');
    await page.getByRole('button', { name: 'Generate plan' }).click();
    await expect(page.getByText('Budget plan v1')).toBeVisible();
    await staffApprove(page, 'Plan sent to the client.');

    await asFarzana(page);
    await page.getByRole('link', { name: 'Review your budget plan' }).click();
    await clientApprove(page, 'Approve', 'Approve plan');

    // 5. Tanvir generates and approves the creatives in the studio; Farzana approves all of them.
    await asTanvir(page);
    await openAdmin(page, 'Studio', 'Creative studio');
    await page
      .getByRole('navigation', { name: 'Plans waiting for creatives' })
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await page.getByRole('button', { name: 'Skip to Final Ad' }).click();
    await page.getByRole('button', { name: 'Generate creatives' }).click();
    await expect(
      page.getByRole('list', { name: 'Creatives v1' }).getByRole('listitem'),
    ).toHaveCount(4);
    await staffApprove(page, 'Creatives sent to the client.');

    //    Publishing is blocked until the client connects Meta (D9).
    await asFarzana(page);
    await page.getByRole('link', { name: 'Review your creatives' }).click();
    await expect(
      page.getByRole('list', { name: 'Your creatives' }).getByRole('listitem'),
    ).toHaveCount(4);
    await clientApprove(page, 'Approve all', 'Approve all');

    await asTanvir(page);
    await openAdmin(page, 'Publishing', 'Publishing queue');
    await expect(page.getByText('Waiting for the client to connect Meta')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish to Meta' })).toHaveCount(0);

    //    Home asks Farzana to connect Meta (D9); she connects the fake account in Settings.
    await asFarzana(page);
    await page.getByRole('link', { name: 'Connect Meta' }).last().click();
    await expect(page).toHaveURL('/app/settings');
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('Kanchan Bake House Ads')).toBeVisible();

    // 6. Tanvir publishes, then opens the live campaign: no results yet.
    await asTanvir(page);
    await openAdmin(page, 'Publishing', 'Publishing queue');
    await page.getByRole('button', { name: 'Publish to Meta' }).click();
    await expect(page.getByText('The campaign is live on Meta.')).toBeVisible();
    await page.getByRole('link', { name: 'Open the campaign' }).click();
    await expect(page.getByText('No results yet')).toBeVisible();

    // 7. Fourteen days pass (the demo toolbar); Tanvir sees the results and the recommendations.
    await page.getByRole('button', { name: 'Skip to results' }).click();
    await expect(tile(page, 'Messages')).toHaveText('214');
    await expect(tile(page, 'Spend')).toHaveText('৳28,450.00');
    await expect(page.getByRole('region', { name: 'Next-run recommendations' })).toContainText(
      RECOMMENDATION,
    );
    await expect(page.getByRole('button', { name: 'Skip to results' })).toBeDisabled();

    //    Farzana sees the results and the summary only (D14).
    await asFarzana(page);
    await page.getByRole('link', { name: 'See your results' }).click();
    await expect(tile(page, 'Messages')).toHaveText('214');
    await expect(tile(page, 'Click-through rate (CTR)')).toHaveText('2.04%');
    await expect(page.getByRole('region', { name: 'What Alias learned' })).toContainText(
      'Your ads started 214 message conversations',
    );
    await expect(page.getByRole('main')).not.toContainText(RECOMMENDATION);
  });
});
