import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import {
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  seedDemo,
} from './support';

// The creative studio (`/admin/studio`, skeleton D): Generate creatives ("generating…", the
// shared delay) → set v1 in staff review → Approve → send to client.

const queue = (page: Page) => page.getByRole('navigation', { name: 'Plans waiting for creatives' });
const creatives = (page: Page) => page.getByRole('list', { name: 'Creatives v1' });

test.describe('happy paths', () => {
  test('from plan_approved: generate the creatives, review them, send them to the client', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'tanvir' });
    await page.goto('/admin/studio');
    await expect(queue(page).getByRole('link')).toContainText([
      'Gazipur Green Nursery',
      'Kanchan Bake House',
    ]);
    await queue(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await expect(queue(page).getByRole('link', { name: /Kanchan Bake House/ })).toContainText(
      'Needs creatives',
    );

    // 6-stage pipeline cards are shown; Skip to Final Ad jumps straight to Generate creatives.
    await expect(
      page.getByRole('group', { name: 'Creative studio stages' }).getByRole('button'),
    ).toHaveCount(6);
    await page.getByRole('button', { name: 'Skip to Final Ad' }).click();

    await page.getByRole('button', { name: 'Generate creatives' }).click();
    await expect(creatives(page).getByRole('listitem')).toHaveCount(4);
    await expect(creatives(page).locator('[data-placement="feed"]')).toHaveCount(2);
    await expect(creatives(page).locator('[data-placement="story"]')).toHaveCount(2);
    await expect(page.getByText('Staff review')).toBeVisible();
    // One primary action per state: Generate is gone, Approve is here.
    await expect(page.getByRole('button', { name: 'Generate creatives' })).toHaveCount(0);

    // Edit the first creative's copy & style before approving.
    await page.getByRole('button', { name: 'Edit copy & style' }).first().click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel('Headline').fill('Fresh cakes daily');
    await editDialog.getByLabel('Primary text').fill('Delivered across Dhanmondi.');
    await editDialog.getByLabel('Readability scrim').click();
    await editDialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Creative updated.')).toBeVisible();
    await expect(creatives(page).getByText('Fresh cakes daily')).toBeVisible();

    // Regenerate the second creative with optional feedback.
    await page.getByRole('button', { name: 'Regenerate' }).nth(1).click();
    const regenDialog = page.getByRole('dialog');
    await regenDialog.getByLabel('Feedback (optional)').fill('Show custom cake instead');
    await regenDialog.getByRole('button', { name: 'Regenerate creative' }).click();
    await expect(page.getByText('Creative regenerated.')).toBeVisible();
    await expect(creatives(page).getByText('Book your custom cake today')).toBeVisible();

    await page.getByRole('button', { name: 'Send to client' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
    await expect(page.getByText('Creatives sent to the client.')).toBeVisible();
    await expect(page.getByText('Client review')).toBeVisible();
    await expect(page.getByText('Waiting for the client to approve the creatives.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send to client' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit copy & style' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Regenerate' })).toHaveCount(0);

    // The client sees them in client_review, including the edited copy.
    const farzana = await context.newPage();
    await prepareDemo(farzana, 'farzana');
    await farzana.goto('/app/campaigns?org=org-kanchan-bake-house&step=creatives');
    await expect(
      farzana.getByRole('list', { name: 'Your creatives' }).getByRole('listitem'),
    ).toHaveCount(4);
    await expect(farzana.getByText('Fresh cakes daily')).toBeVisible();
    await expect(farzana.getByRole('button', { name: 'Approve all' })).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('with the simulated delay on, the button says "Generating the creatives…" first', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'tanvir' });
    // Runs after `prepareDemo`'s script, so the delay is back on for this test only.
    await page.addInitScript(() => {
      (globalThis as { __ALIAS_DEMO_NO_DELAYS__?: boolean }).__ALIAS_DEMO_NO_DELAYS__ = false;
    });
    await page.goto('/admin/studio');
    await queue(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await page.getByRole('button', { name: 'Skip to Final Ad' }).click();
    await page.getByRole('button', { name: 'Generate creatives' }).click();
    await expect(page.getByRole('button', { name: 'Generating the creatives…' })).toBeVisible();
    await expect(creatives(page).getByRole('listitem')).toHaveCount(4, { timeout: 10_000 });
  });

  test('no approved plan yet: the 6 stages stay visible and advancing is blocked', async ({
    page,
  }) => {
    const base = buildCheckpoint('plan_in_client_review');
    await seedDemo(
      page,
      {
        ...base,
        runs: base.runs.map((r) =>
          r.organisationId === ORGANISATIONS.gazipurNursery ? { ...r, stage: 'live' as const } : r,
        ),
      },
      'tanvir',
    );
    await page.goto('/admin/studio');
    await expect(pageHeading(page, 'Creative studio')).toBeVisible();
    await expect(
      page.getByRole('group', { name: 'Creative studio stages' }).getByRole('button'),
    ).toHaveCount(6);
    await expect(
      page.getByRole('group', { name: 'Creative studio stages' }).getByRole('button').first(),
    ).toBeDisabled();
    await expect(page.getByText('No plans waiting for creatives')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip to Final Ad' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Generate creatives' })).toHaveCount(0);
  });

  test('cancelling edit copy & style leaves the creative unchanged', async ({ page }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'tanvir' });
    await page.goto('/admin/studio');
    await queue(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await page.getByRole('button', { name: 'Skip to Final Ad' }).click();
    await page.getByRole('button', { name: 'Generate creatives' }).click();
    await page.getByRole('button', { name: 'Edit copy & style' }).first().click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel('Headline').fill('Unsaved headline');
    await editDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(creatives(page).getByText('Unsaved headline')).toHaveCount(0);
  });

  test('staff can step through Background, Product, Composite, and Final Ad in order', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'tanvir' });
    await page.goto('/admin/studio');
    await queue(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await page.getByRole('button', { name: 'Continue to 4. Product' }).click();
    await page.getByRole('button', { name: 'Continue to 5. Composite' }).click();
    await page.getByRole('button', { name: 'Continue to 6. Final Ad' }).click();
    await expect(page.getByRole('button', { name: 'Generate creatives' })).toBeVisible();
  });

  test('once the client approved the creatives, the run leaves the queue', async ({ page }) => {
    const base = buildCheckpoint('creatives_approved');
    await seedDemo(
      page,
      {
        ...base,
        runs: base.runs.map((r) =>
          r.organisationId === ORGANISATIONS.gazipurNursery ? { ...r, stage: 'live' as const } : r,
        ),
      },
      'nusrat',
    );
    await page.goto('/admin/studio');
    await expect(page.getByText('No plans waiting for creatives')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate creatives' })).toHaveCount(0);
  });

  test('at start, Gazipur Green Nursery sorts first in Studio with its 4 SVG previews in staff review', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'tanvir' });
    await page.goto('/admin/studio');
    await expect(queue(page).getByRole('link').first()).toContainText('Gazipur Green Nursery');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Gazipur Green Nursery' }),
    ).toBeVisible();
    await expect(creatives(page).getByRole('listitem')).toHaveCount(4);
    await expect(creatives(page).locator('[data-placement="feed"]')).toHaveCount(2);
    await expect(creatives(page).locator('[data-placement="story"]')).toHaveCount(2);
    await expect(page.getByText('Staff review')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'tanvir' });
      await page.goto('/admin/studio');
      await queue(page)
        .getByRole('link', { name: /Kanchan Bake House/ })
        .click();
      await expect(creatives(page).getByRole('listitem')).toHaveCount(4);
      await expectNoAxeViolations(page);
    });
  }

  test('at 375px mobile populated studio and Edit copy & style dialog have no horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'plan_approved', { persona: 'tanvir' });
    await page.goto('/admin/studio');
    await queue(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await expect(
      page.getByRole('group', { name: 'Creative studio stages' }).getByRole('button'),
    ).toHaveCount(6);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: 'Skip to Final Ad' }).click();
    await page.getByRole('button', { name: 'Generate creatives' }).click();
    await expect(creatives(page).getByRole('listitem')).toHaveCount(4);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: 'Edit copy & style' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('error cases', () => {
  test('a client opening the studio is refused', async ({ page }) => {
    await seedCheckpoint(page, 'plan_approved', { persona: 'farzana' });
    await page.goto('/admin/studio');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate creatives' })).toHaveCount(0);
  });

  test('edit controls are hidden when creatives are already in client_review', async ({ page }) => {
    await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'tanvir' });
    await page.goto('/admin/studio');
    await queue(page)
      .getByRole('link', { name: /Kanchan Bake House/ })
      .click();
    await expect(creatives(page).getByRole('listitem')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Edit copy & style' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Regenerate' })).toHaveCount(0);
  });
});
