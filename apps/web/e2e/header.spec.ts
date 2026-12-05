import { expect, type Page, test } from '@playwright/test';

const designSystemLink = (page: Page) => page.getByRole('link', { name: 'Design system' });
const wordmark = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Alias' });

/** The theme toggle checks "System" once React has hydrated, so the page is interactive. */
async function waitForHydration(page: Page) {
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
}

test.describe('happy paths', () => {
  test('Design system on / opens /design, and the wordmark on /design returns to /', async ({
    page,
  }) => {
    await page.goto('/');
    await waitForHydration(page);

    await designSystemLink(page).click();
    await expect(page).toHaveURL('/design');
    await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();

    await wordmark(page).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Alias prototype' })).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('at 375px the link shows only its icon, keeps its name, and nothing scrolls sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await waitForHydration(page);

    const link = designSystemLink(page);
    await expect(link).toBeVisible();
    await expect(link).toHaveAccessibleName('Design system');
    // The label is `sr-only` below `sm`: still in the accessibility tree, but 1px wide.
    const labelBox = await link.locator('span').boundingBox();
    expect(labelBox?.width ?? 0).toBeLessThanOrEqual(1);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('at desktop width the link shows its label', async ({ page }) => {
    await page.goto('/');
    await expect(designSystemLink(page).getByText('Design system')).toBeVisible();
    const labelBox = await designSystemLink(page).locator('span').boundingBox();
    expect(labelBox?.width ?? 0).toBeGreaterThan(1);
  });

  test('Tab reaches the wordmark, then Design system, then the theme toggle', async ({ page }) => {
    await page.goto('/');
    await waitForHydration(page);

    await page.keyboard.press('Tab');
    await expect(wordmark(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(designSystemLink(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: 'System' })).toBeFocused();
  });
});

test.describe('error cases', () => {
  test('aria-current is absent on / and "page" on /design', async ({ page }) => {
    await page.goto('/');
    await expect(designSystemLink(page)).not.toHaveAttribute('aria-current');

    await page.goto('/design');
    await expect(designSystemLink(page)).toHaveAttribute('aria-current', 'page');
  });

  test('both links are real <a href> elements', async ({ page }) => {
    await page.goto('/design');
    await expect(designSystemLink(page)).toHaveAttribute('href', '/design');
    await expect(wordmark(page)).toHaveAttribute('href', '/');
    expect(await designSystemLink(page).evaluate((element) => element.tagName)).toBe('A');
    expect(await wordmark(page).evaluate((element) => element.tagName)).toBe('A');
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('both links still navigate', async ({ page }) => {
      await page.goto('/');
      await designSystemLink(page).click();
      await expect(page).toHaveURL('/design');
      await expect(designSystemLink(page)).toHaveAttribute('aria-current', 'page');

      await wordmark(page).click();
      await expect(page).toHaveURL('/');
    });
  });
});
