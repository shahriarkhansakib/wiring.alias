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

    // Record the class on <html> at the moment the parser inserts the header, which comes right
    // after next-themes' inline script and long before React hydrates. If the class is there
    // then, the first paint is already dark.
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        if (document.querySelector('header')) {
          (window as { darkWhenHeaderParsed?: boolean }).darkWhenHeaderParsed =
            document.documentElement.classList.contains('dark');
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    const darkWhenHeaderParsed = await page.evaluate(
      () => (window as { darkWhenHeaderParsed?: boolean }).darkWhenHeaderParsed,
    );
    expect(darkWhenHeaderParsed).toBe(true);
    await waitForThemeToggle(page, 'Dark');
  });

  test('the toggle is reachable with Tab and operable with the arrow keys', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await waitForThemeToggle(page, 'System');

    // The toggle comes right after the Design system link (header.spec.ts checks the whole Tab
    // order). Tab from that link lands on the checked radio of the group.
    await page.getByRole('link', { name: 'Design system' }).focus();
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
  test('an unknown saved theme does not break the page, and the toggle still works', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => window.localStorage.setItem('theme', 'purple'));
    await page.emulateMedia({ colorScheme: 'light' });

    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'More customers from your Facebook and Instagram ads',
      }),
    ).toBeVisible();
    // Wait for client hydration before clicking the theme toggle (none of the radios is checked
    // for an unknown saved theme, so `waitForThemeToggle` cannot be used here).
    await expect(page.getByRole('combobox', { name: 'Checkpoint' })).toBeEnabled();
    await chooseTheme(page, 'Dark');
    await expect(html(page)).toHaveClass(/\bdark\b/);
    expect(errors).toEqual([]);
  });
});
