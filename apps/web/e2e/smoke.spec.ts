import { expect, test } from '@playwright/test';

test.describe('happy paths', () => {
  test('the landing page shows its heading', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'More customers from your Facebook and Instagram ads',
      }),
    ).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('the home page has no horizontal scroll at 375px wide', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('error cases', () => {
  test('an unknown route returns the 404 page', async ({ page }) => {
    const response = await page.goto('/this-route-does-not-exist');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  });
});
