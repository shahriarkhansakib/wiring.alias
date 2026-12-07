import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  adminNav,
  clientNav,
  collectConsoleProblems,
  horizontalOverflow,
  pageHeading,
  prepareDemo,
  WCAG_22_AA,
} from './support';

// The client shell (mobile-first) and the admin shell (desktop-first): navigation, the current
// page, the workspace switcher, the persona menu, small screens, axe and hydration.

const CLIENT_PATHS = [
  '/app',
  '/app/chat',
  '/app/brief',
  '/app/plan',
  '/app/creatives',
  '/app/campaigns',
  '/app/history',
  '/app/settings',
];

test.describe('happy paths', () => {
  test('the client navigation moves between pages and marks the current one', async ({ page }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');
    await clientNav(page).getByRole('link', { name: 'Brief' }).click();
    await expect(page).toHaveURL('/app/brief');
    await expect(pageHeading(page, 'Your brief')).toBeVisible();
    await expect(clientNav(page).getByRole('link', { name: 'Brief' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(clientNav(page).getByRole('link', { name: 'Home' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  test("the workspace switcher lists Farzana's two organisations and switches", async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app');
    const switcher = page.getByRole('button', { name: 'Workspace: Kanchan Bake House' });
    await switcher.click();
    const options = page.getByRole('menuitemradio');
    await expect(options).toHaveText(['Kanchan Bake House', 'Kanchan Catering']);
    await expect(page.getByRole('menuitemradio', { name: 'Kanchan Bake House' })).toBeChecked();

    await page.getByRole('menuitemradio', { name: 'Kanchan Catering' }).click();
    await expect(page.getByRole('button', { name: 'Workspace: Kanchan Catering' })).toBeVisible();
    // The choice is stored in the session, so it survives a reload.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Workspace: Kanchan Catering' })).toBeVisible();
  });

  test('the admin sidebar moves between sections and marks the current one', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin');
    await adminNav(page).getByRole('link', { name: 'Planner' }).click();
    await expect(pageHeading(page, 'Budget planner')).toBeVisible();
    await expect(adminNav(page).getByRole('link', { name: 'Planner' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('Sign out in the persona menu signs out and leads to /sign-in', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Account menu for Tanvir Hasan' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/sign-in');
    await expect(page.getByRole('combobox', { name: 'View as' })).toHaveText('Signed out');
  });
});

test.describe('edge cases', () => {
  test('a section stays current on its detail page (/admin/clients/[id])', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/clients/org-kanchan-bake-house');
    await expect(adminNav(page).getByRole('link', { name: 'Clients' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(adminNav(page).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  test('at 375px the client navigation opens in a Sheet and no client route scrolls sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await prepareDemo(page, 'farzana');
    for (const path of CLIENT_PATHS) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    }

    await expect(clientNav(page)).toBeHidden();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const sheet = page.getByRole('dialog', { name: 'Navigation' });
    await sheet.getByRole('link', { name: 'History' }).click();
    await expect(page).toHaveURL('/app/history');
    await expect(sheet).toBeHidden();
  });

  test('below lg the admin sidebar moves into a Sheet', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin');
    await expect(adminNav(page)).toBeHidden();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const sheet = page.getByRole('dialog', { name: 'Admin navigation' });
    await expect(sheet.getByRole('link', { name: 'Staff' })).toBeVisible();
    await sheet.getByRole('link', { name: 'Inbox' }).click();
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
  });

  test('the client shell and /sign-in hydrate with no console errors or warnings', async ({
    page,
  }) => {
    const problems = collectConsoleProblems(page);
    await prepareDemo(page, 'farzana');
    await page.goto('/app/plan');
    await expect(pageHeading(page, 'Budget plan')).toBeVisible();
    await page.goto('/sign-in');
    await expect(pageHeading(page, 'Sign in')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('the admin shell, with and without an [id] check, hydrates with no console problems', async ({
    page,
  }) => {
    const problems = collectConsoleProblems(page);
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin');
    await expect(pageHeading(page, 'Dashboard')).toBeVisible();
    await page.goto('/admin/clients/org-shapla-weaves');
    await expect(pageHeading(page, 'Shapla Weaves')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('Tab goes from the demo toolbar into the admin sidebar', async ({ page }) => {
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin');
    await expect(adminNav(page)).toBeVisible();
    await page.getByRole('button', { name: 'Hide demo tools' }).focus();
    await page.keyboard.press('Tab');
    // The sidebar's wordmark, then its first item (the header's wordmark is hidden from lg up).
    await expect(
      page.getByRole('complementary').getByRole('link', { name: 'Alias' }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(adminNav(page).getByRole('link', { name: 'Dashboard' })).toBeFocused();
  });

  for (const theme of ['light', 'dark'] as const) {
    for (const [persona, path, title] of [
      ['farzana', '/app', 'Home'],
      ['nusrat', '/admin', 'Dashboard'],
    ] as const) {
      test(`axe finds no WCAG 2.2 AA violations on ${path} in the ${theme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        await prepareDemo(page, persona);
        await page.goto(path);
        await expect(pageHeading(page, title)).toBeVisible();
        const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
});

test.describe('error cases', () => {
  test('after signing out, opening the client area again goes to /sign-in', async ({ page }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Account menu for Farzana Akter' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/sign-in');
    await page.goto('/app/settings');
    await expect(page).toHaveURL('/sign-in');
  });
});
