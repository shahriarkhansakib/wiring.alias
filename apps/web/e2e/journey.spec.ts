import type { DemoState } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { applyApproveCreatives, applyGenerateCreatives } from '@/lib/data/creatives';
import { applySignIn, applySignOut } from '@/lib/data/session';
import {
  DEMO_STORAGE_KEY,
  ORGANISATIONS,
  pageHeading,
  prepareDemo,
  SESSION_STORAGE_KEY,
  seedCheckpoint,
} from './support';

// THE JOURNEY TEST: the main path through the app, one long test that grows with each skeleton
// issue. B1 (#11) starts it: from `start` to brief v1 in `staff_review`. C (#13) continues it in a
// staff tab: brief review (v1, then v2 after the client's change request) and the planner. B2
// (#12) makes the client's decisions real clicks: Request changes and Approve on the brief, the
// plan and the creatives, and Connect Meta. D extends it from there (the studio, publishing,
// results).

/**
 * Staff work skeleton D has no screens for yet (the creative studio): applied in Node to the saved
 * demo with the data layer's own transitions, as Tanvir, then saved back. Other tabs pick the
 * change up through the `storage` event; the writing tab doesn't get that event, so it reloads,
 * and its stale in-memory demo can never overwrite the change.
 */
async function asTanvirInTheDataLayer(page: Page, change: (state: DemoState) => DemoState) {
  const saved: DemoState = await page.evaluate(
    (key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'),
    DEMO_STORAGE_KEY,
  );
  const next = applySignOut(change(applySignIn(saved, { email: 'tanvir@alias.example' })));
  await page.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
    key: DEMO_STORAGE_KEY,
    value: JSON.stringify(next),
  });
  await page.reload();
}

/** The client approves the open brief, plan or creatives through its confirm dialog: then Home. */
async function clientApprove(page: Page, button: string, confirm: string) {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: confirm }).click();
  await expect(page).toHaveURL('/app');
}

/** Approves the open brief or plan in the staff tab through its confirm dialog. */
async function staffApprove(page: Page, done: string) {
  await page.getByRole('button', { name: 'Approve → send to client' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve and send' }).click();
  await expect(page.getByText(done)).toBeVisible();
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
  test('the journey: landing → intake → brief (v1, change request, v2) → plan → creatives → Connect Meta', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'start');

    // 1. Landing: Start a free chat.
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Start a free chat' }).click();
    await expect(pageHeading(page, 'Chat with Alias')).toBeVisible();

    // 2. The intake: every question answered with a quick reply (the story's answers).
    await answer(page, 'Custom cakes');
    await answer(page, 'More orders through Facebook and Instagram messages');
    await answer(page, 'Dhanmondi, Mohammadpur and Lalmatia');
    await answer(page, '৳30,000 for 14 days');

    // 3. The email step: any email creates the account, signed in as Farzana (the map).
    await page.getByRole('textbox', { name: 'Your email' }).fill('new.client@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL('/app/chat');
    await expect(pageHeading(page, 'Chat')).toBeVisible();
    await expect(page.getByRole('log')).toContainText('Your brief is with the Alias team');
    const session = await page.evaluate(
      (key) => JSON.parse(window.sessionStorage.getItem(key) ?? 'null'),
      SESSION_STORAGE_KEY,
    );
    expect(session).toEqual({
      personaId: 'persona-farzana',
      selectedOrganisationId: ORGANISATIONS.kanchanBakeHouse,
    });

    // 4. Home: the brief is being prepared, the Stepper is on Brief.
    await page
      .getByRole('navigation', { name: 'Client area' })
      .getByRole('link', { name: 'Home' })
      .click();
    await expect(
      page.getByRole('heading', { name: 'The Alias team is preparing your brief' }),
    ).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toContainText('Brief');

    // Brief v1 waits for staff (D8), on run 1 of Kanchan Bake House.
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

    // 5. Tanvir, in a staff tab, opens brief v1 from the dashboard and sends it to the client.
    const staff = await context.newPage();
    await prepareDemo(staff, 'tanvir');
    await staff.goto('/admin');
    await staff.getByRole('link', { name: 'Review the next brief' }).click();
    await expect(pageHeading(staff, 'Brief review')).toBeVisible();
    await staffApprove(staff, 'Brief sent to the client.');
    await page.reload();
    await expect(page.getByRole('link', { name: 'Review your brief' })).toBeVisible();

    // 6. Farzana requests changes on /app/brief (D6); brief v2 comes back to Tanvir with her
    //    comment, and her screen waits with v1 readable.
    await page.getByRole('link', { name: 'Review your brief' }).click();
    await page.getByRole('button', { name: 'Request changes' }).click();
    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: 'What would you like changed?' })
      .fill('Add cookie boxes for Eid gifts');
    await page.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText('The Alias team is preparing this')).toBeVisible();
    await staff.goto('/admin');
    await staff.getByRole('link', { name: 'Review the next brief' }).click();
    await expect(staff.getByText('Version 2 of 2')).toBeVisible();
    await expect(staff.getByText('Add cookie boxes for Eid gifts')).toBeVisible();
    await staffApprove(staff, 'Brief sent to the client.');

    // 7. Farzana sees v2 (her tab updates by itself) and approves it; Home moves on.
    await expect(page.getByText('Version 2 · Version 1: changes requested')).toBeVisible();
    await clientApprove(page, 'Approve', 'Approve brief');
    await expect(
      page.getByRole('heading', { name: 'The Alias team is preparing your budget plan' }),
    ).toBeVisible();

    // 8. Tanvir generates the plan and sends it; Farzana approves it on /app/plan.
    await staff.goto('/admin/planner');
    await staff.getByRole('button', { name: 'Generate plan' }).click();
    await expect(staff.getByText('Budget plan v1')).toBeVisible();
    await staffApprove(staff, 'Plan sent to the client.');
    await page.getByRole('link', { name: 'Review your budget plan' }).click();
    await clientApprove(page, 'Approve', 'Approve plan');

    const runId: string = run.id;

    // 9. The creatives, until skeleton D builds the studio: generated and approved by Tanvir
    //    through the data layer in Node. Farzana approves all of them on /app/creatives.
    await asTanvirInTheDataLayer(page, (state) =>
      applyApproveCreatives(applyGenerateCreatives(state, { runId }), { runId, side: 'staff' }),
    );
    await page.getByRole('link', { name: 'Review your creatives' }).click();
    await expect(
      page.getByRole('list', { name: 'Your creatives' }).getByRole('listitem'),
    ).toHaveCount(4);
    await clientApprove(page, 'Approve all', 'Approve all');

    // 10. Home asks her to connect Meta (D9); she connects the fake account in Settings.
    await page.getByRole('link', { name: 'Connect Meta' }).click();
    await expect(page).toHaveURL('/app/settings');
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('Kanchan Bake House Ads')).toBeVisible();
    await page.goto('/app');
    await expect(
      page.getByRole('heading', { name: 'The Alias team is publishing your campaign' }),
    ).toBeVisible();

    // Skeleton D continues here: Tanvir publishes from the publishing queue.
  });
});
