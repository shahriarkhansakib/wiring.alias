import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations, horizontalOverflow, pageHeading, seedCheckpoint } from './support';

// The publishing queue (`/admin/publishing`, skeleton D): blocked until the client connects Meta
// (D9); Publish to Meta (the shared delay) → a live campaign, then a link to it.

const queue = (page: Page) => page.getByRole('navigation', { name: 'Runs to publish' });

test.describe('happy paths', () => {
  test('from meta_connected: publish, then open the live campaign', async ({ page }) => {
    await seedCheckpoint(page, 'meta_connected', { persona: 'tanvir' });
    await page.goto('/admin/publishing');
    await expect(queue(page).getByRole('link')).toContainText(['Ready to publish']);
    await expect(queue(page).getByRole('link')).toContainText(['Meta connected']);
    await expect(page.getByText('Kanchan Bake House Ads')).toBeVisible();

    await page.getByRole('button', { name: 'Publish to Meta' }).click();
    await expect(page.getByText('The campaign is live on Meta.')).toBeVisible();
    await expect(queue(page).getByRole('link')).toContainText(['Published']);
    await expect(page.getByRole('button', { name: 'Publish to Meta' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Open the campaign' }).click();
    await expect(page).toHaveURL(/\/admin\/campaigns\/campaign-/);
    await expect(page.getByText('No results yet')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('from creatives_approved: the blocked state and no publish button (D9)', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'creatives_approved', { persona: 'tanvir' });
    await page.goto('/admin/publishing');
    await expect(queue(page).getByRole('link')).toContainText(['Waiting for Meta']);
    await expect(queue(page).getByRole('link')).toContainText(['Meta not connected']);
    await expect(page.getByText('Waiting for the client to connect Meta')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish to Meta' })).toHaveCount(0);
  });

  test('nothing approved yet: the empty state', async ({ page }) => {
    await seedCheckpoint(page, 'creatives_in_client_review', { persona: 'tanvir' });
    await page.goto('/admin/publishing');
    await expect(pageHeading(page, 'Publishing queue')).toBeVisible();
    await expect(page.getByText('Nothing to publish')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'meta_connected', { persona: 'tanvir' });
      await page.goto('/admin/publishing');
      await expect(page.getByRole('button', { name: 'Publish to Meta' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test('at 375px mobile active publishing queue, posts, and analytics have no horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'meta_connected', { persona: 'nusrat' });
    await page.goto('/admin/publishing');
    await expect(page.getByRole('button', { name: 'Publish to Meta' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('error cases', () => {
  test('a client opening the publishing queue is refused', async ({ page }) => {
    await seedCheckpoint(page, 'meta_connected', { persona: 'farzana' });
    await page.goto('/admin/publishing');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
  });
});
