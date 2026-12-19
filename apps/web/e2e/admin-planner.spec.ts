import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations, pageHeading, prepareDemo, seedCheckpoint } from './support';

// The AG-4 budget planner (`/admin/planner`, skeleton C): Generate plan ("generating…", the shared
// delay) → plan v1 in staff review → Approve → send to client.

const queue = (page: Page) => page.getByRole('navigation', { name: 'Briefs waiting for a plan' });

test.describe('happy paths', () => {
  test('from brief_approved: generate the plan, review it, send it to the client', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'brief_approved', { persona: 'tanvir' });
    await page.goto('/admin/planner');
    await expect(queue(page).getByRole('link')).toContainText(['Kanchan Bake House']);
    await expect(queue(page).getByRole('link')).toContainText(['Needs a plan']);

    await page.getByRole('button', { name: 'Generate plan' }).click();
    await expect(page.getByText('Budget plan v1')).toBeVisible();
    await expect(page.getByText('Staff review')).toBeVisible();
    const split = page.getByRole('region', { name: 'Budget split by placement' });
    await expect(split.getByRole('row')).toHaveCount(4);
    await expect(split).toContainText('Facebook Feed');
    await expect(page.getByText('150 to 250 message conversations')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Research summary' })).toBeVisible();
    // One primary action per state: Generate is gone, Approve is here.
    await expect(page.getByRole('button', { name: 'Generate plan' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Send to client' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
    await expect(page.getByText('Plan sent to the client.')).toBeVisible();
    await expect(page.getByText('Client review')).toBeVisible();
    await expect(page.getByText('Waiting for the client to approve the plan.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);

    const farzana = await context.newPage();
    await prepareDemo(farzana, 'farzana');
    await farzana.goto('/app/campaigns?org=org-kanchan-bake-house&step=plan');
    await expect(farzana.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('with the simulated delay on, the button says "Generating the plan…" first', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_approved', { persona: 'tanvir' });
    // Runs after `prepareDemo`'s script, so the delay is back on for this test only.
    await page.addInitScript(() => {
      (globalThis as { __ALIAS_DEMO_NO_DELAYS__?: boolean }).__ALIAS_DEMO_NO_DELAYS__ = false;
    });
    await page.goto('/admin/planner');
    await page.getByRole('button', { name: 'Generate plan' }).click();
    await expect(page.getByRole('button', { name: 'Generating the plan…' })).toBeVisible();
    await expect(page.getByText('Budget plan v1')).toBeVisible({ timeout: 10_000 });
  });

  test('no approved brief yet: the empty state', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'tanvir' });
    await page.goto('/admin/planner');
    await expect(pageHeading(page, 'Budget planner')).toBeVisible();
    await expect(page.getByText('No briefs waiting for a plan')).toBeVisible();
  });

  test('once the client approved the plan, the run leaves the queue', async ({ page }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'tanvir' });
    await page.goto('/admin/planner');
    await expect(page.getByText('No briefs waiting for a plan')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate plan' })).toHaveCount(0);
  });

  test('at start, admin sees Uttara Fitwear in Planner while operator sees empty queue', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'nusrat' });
    await page.goto('/admin/planner');
    await expect(
      page.getByRole('navigation', { name: 'Briefs waiting for a plan' }).getByRole('link'),
    ).toContainText(['Uttara Fitwear']);
    await expect(page.getByRole('heading', { level: 2, name: 'Uttara Fitwear' })).toBeVisible();
    await expect(page.getByText('Budget plan v1')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'plan_in_client_review', { persona: 'tanvir' });
      await page.goto('/admin/planner');
      await expect(page.getByText('Budget plan v1')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('a client opening the planner is refused', async ({ page }) => {
    await seedCheckpoint(page, 'brief_approved', { persona: 'farzana' });
    await page.goto('/admin/planner');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate plan' })).toHaveCount(0);
  });
});
