import { expect, type Page, test } from '@playwright/test';

/** The toggle has no checked option until React has hydrated and read the saved theme. */
async function waitForThemeToggle(page: Page, checkedOption: string) {
  await expect(page.getByRole('radio', { name: checkedOption })).toBeChecked();
}

/**
 * Chooses a theme the way a user does: by clicking the visible option. The radio itself is
 * visually hidden inside its label, so the label (icon and text) is what receives the click.
 */
async function chooseTheme(page: Page, option: 'Light' | 'Dark' | 'System') {
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: option }) })
    .click();
}

const html = (page: Page) => page.locator('html');

test.describe('happy paths', () => {
  test('the toggle switches <html> to dark and back to light', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await waitForThemeToggle(page, 'System');

    await chooseTheme(page, 'Dark');
    await expect(html(page)).toHaveClass(/\bdark\b/);

    await chooseTheme(page, 'Light');
    await expect(html(page)).not.toHaveClass(/\bdark\b/);
  });

  test('with no saved choice, a dark system setting opens the page dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(html(page)).toHaveClass(/\bdark\b/);
    await waitForThemeToggle(page, 'System');
  });

  test('with no saved choice, a light system setting opens the page light', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await waitForThemeToggle(page, 'System');
    await expect(html(page)).not.toHaveClass(/\bdark\b/);
  });
});

test.describe('edge cases', () => {
  test('the chosen theme survives a reload, with no flash of the light theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await waitForThemeToggle(page, 'System');
    await chooseTheme(page, 'Dark');

    // Read the class once, as soon as the HTML is parsed and before React hydrates: next-themes'
    // inline script must already have applied the saved theme (no retrying assertion here).
    await page.reload({ waitUntil: 'domcontentloaded' });
    const darkBeforeHydration = await page.evaluate(() =>
      document.documentElement.classList.contains('dark'),
    );
    expect(darkBeforeHydration).toBe(true);
    await waitForThemeToggle(page, 'Dark');
  });

  test('the toggle is reachable with Tab and operable with the arrow keys', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await waitForThemeToggle(page, 'System');

    // The header is the first thing on the page; Tab lands on the checked radio of the group.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: 'System' })).toBeFocused();

    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
    await expect(html(page)).toHaveClass(/\bdark\b/);
  });

  test('at 375px the toggle keeps its accessible names while showing icons only', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await waitForThemeToggle(page, 'System');
    for (const name of ['Light', 'Dark', 'System']) {
      await expect(page.getByRole('radio', { name })).toBeAttached();
    }
    // The visible label text is clipped to 1px (sr-only) on small screens.
    const labelWidth = await page
      .getByText('System', { exact: true })
      .evaluate((label) => label.getBoundingClientRect().width);
    expect(labelWidth).toBeLessThanOrEqual(1);
  });
});

test.describe('error cases', () => {
  test('a saved theme that is not light, dark or system falls back without errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => window.localStorage.setItem('theme', 'purple'));
    await page.emulateMedia({ colorScheme: 'light' });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Alias prototype' })).toBeVisible();
    await chooseTheme(page, 'Dark');
    await expect(html(page)).toHaveClass(/\bdark\b/);
    expect(errors).toEqual([]);
  });
});
