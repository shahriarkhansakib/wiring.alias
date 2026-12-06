import type { DemoState } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { applyApproveBrief, applyRequestBriefChanges } from '@/lib/data/briefs';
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
// staff tab: brief review (v1, then v2 after the client's change request) and the planner, up to
// the plan in `client_review`. D extends it from there (the studio, publishing, results).

/**
 * The client's decisions on the brief, until skeleton B2 builds `/app/brief`: applied in Node to
 * the saved demo with the data layer's own transitions, as Farzana, then saved back. Other tabs
 * pick the change up through the `storage` event; the writing tab doesn't get that event, so it
 * reloads, and its stale in-memory demo can never overwrite the change.
 */
async function asFarzanaInTheDataLayer(page: Page, change: (state: DemoState) => DemoState) {
  const saved: DemoState = await page.evaluate(
    (key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'),
    DEMO_STORAGE_KEY,
  );
  const next = applySignOut(
    change(applySignIn(saved, { email: 'farzana@kanchanbakehouse.example' })),
  );
  await page.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
    key: DEMO_STORAGE_KEY,
    value: JSON.stringify(next),
  });
  await page.reload();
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
  test('the journey: landing → intake → brief review (v1, change request, v2) → planner → plan in client review', async ({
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

    // 6. Farzana requests changes (D6); brief v2 comes back to Tanvir with her comment.
    const runId: string = run.id;
    await asFarzanaInTheDataLayer(page, (state) =>
      applyRequestBriefChanges(state, { runId, comment: 'Add cookie boxes for Eid gifts' }),
    );
    await staff.goto('/admin');
    await staff.getByRole('link', { name: 'Review the next brief' }).click();
    await expect(staff.getByText('Version 2 of 2')).toBeVisible();
    await expect(staff.getByText('Add cookie boxes for Eid gifts')).toBeVisible();
    await staffApprove(staff, 'Brief sent to the client.');

    // 7. Farzana approves v2; the brief waits in the planner.
    await asFarzanaInTheDataLayer(page, (state) =>
      applyApproveBrief(state, { runId, side: 'client' }),
    );
    await staff.goto('/admin/planner');
    await staff.getByRole('button', { name: 'Generate plan' }).click();
    await expect(staff.getByText('Budget plan v1')).toBeVisible();
    await staffApprove(staff, 'Plan sent to the client.');

    // 8. Farzana's Home asks her to review the plan.
    await page.reload();
    await expect(page.getByRole('link', { name: 'Review your budget plan' })).toBeVisible();

    // Skeleton D continues here: Farzana approves the plan, Tanvir generates the creatives.
  });
});
