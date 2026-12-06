import { expect, type Page, test } from '@playwright/test';
import {
  DEMO_STORAGE_KEY,
  ORGANISATIONS,
  pageHeading,
  SESSION_STORAGE_KEY,
  seedCheckpoint,
} from './support';

// THE JOURNEY TEST: the main path through the app, one long test that grows with each skeleton
// issue. B1 (#11) starts it: from `start` to brief v1 in `staff_review`. C and D extend it from
// where it ends (the brief review, the planner, the studio, publishing, results).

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
  test('the client journey: landing → intake chat → email → /app/chat → Home, brief v1 in staff_review', async ({
    page,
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

    // Skeleton C continues here: Tanvir reviews brief v1 in /admin/briefs/[id].
  });
});
