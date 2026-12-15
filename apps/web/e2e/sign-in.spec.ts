import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import {
  adminNav,
  clientNav,
  E2E_ACCOUNTS,
  E2E_PASSWORD,
  pageHeading,
  prepareDemo,
  WCAG_22_AA,
} from './support';

const nameField = (page: Page) => page.getByRole('textbox', { name: 'Full name' });
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Email' });
const passwordField = (page: Page) => page.getByRole('textbox', { name: 'Password' });

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.alias.local`;
}

async function signUp(page: Page, name: string, email: string, password: string) {
  await page.goto('/sign-up');
  await nameField(page).fill(name);
  await emailField(page).fill(email);
  await passwordField(page).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/sign-in');
  await emailField(page).fill(email);
  await passwordField(page).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('happy paths', () => {
  test('a new user signs up and lands in /app with no email step, then signs out and signs in again', async ({
    page,
  }) => {
    await prepareDemo(page);
    const email = uniqueEmail('new-client');
    const name = 'Rashed Karim';

    await signUp(page, name, email, 'StrongPass123!');
    await expect(page).toHaveURL('/app');
    await expect(clientNav(page)).toBeVisible();

    await page.getByRole('button', { name: `Account menu for ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/sign-in');

    await signIn(page, email, 'StrongPass123!');
    await expect(page).toHaveURL('/app');
    await expect(clientNav(page)).toBeVisible();
  });

  test('a platform staff member signs in and lands in /admin', async ({ page }) => {
    await prepareDemo(page);
    await signIn(page, E2E_ACCOUNTS.tanvir.email, E2E_PASSWORD);
    await expect(page).toHaveURL('/admin');
    await expect(adminNav(page)).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on /sign-in and /sign-up in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await prepareDemo(page);

      await page.goto('/sign-in');
      await expect(pageHeading(page, 'Sign in')).toBeVisible();
      const signInResults = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(signInResults.violations).toEqual([]);

      await page.goto('/sign-up');
      await expect(pageHeading(page, 'Create an account')).toBeVisible();
      const signUpResults = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(signUpResults.violations).toEqual([]);
    });
  }
});

test.describe('edge cases', () => {
  test('sign-up with an existing email gives a safe, generic message', async ({ page }) => {
    await prepareDemo(page);
    await signUp(page, 'Duplicate User', E2E_ACCOUNTS.farzana.email, 'StrongPass123!');
    await expect(page).toHaveURL('/sign-up');
    await expect(page.locator('form [role="alert"]')).toHaveText(
      'We could not create an account with this email. Try signing in instead.',
    );
  });

  test('very long and Unicode names and emails can sign up and land in /app', async ({ page }) => {
    await prepareDemo(page);
    const longName = `ফারজানা আক্তার ${'ন'.repeat(80)}`;
    const longLocal = `unicode.${'a'.repeat(45)}.${Date.now()}`;
    const email = `${longLocal}@e2e.alias.local`;

    await signUp(page, longName, email, 'StrongPass123!');
    await expect(page).toHaveURL('/app');
    await expect(clientNav(page)).toBeVisible();
  });

  test('/sign-in has no password reset link and points locked-out users to a super admin', async ({
    page,
  }) => {
    await prepareDemo(page);
    await page.goto('/sign-in');
    await expect(page.getByRole('link', { name: /forgot|reset/i })).toHaveCount(0);
    await expect(
      page.getByText('Locked out? Ask an Alias super admin to reset your access.'),
    ).toBeVisible();
  });
});

test.describe('error cases', () => {
  test('signed-out visitor is sent to /sign-in from /app and /admin', async ({ page }) => {
    await prepareDemo(page);
    for (const path of ['/app', '/admin']) {
      await page.goto(path);
      await expect(page).toHaveURL('/sign-in');
      await expect(pageHeading(page, 'Sign in')).toBeVisible();
    }
  });

  test('a client user opening /admin is refused', async ({ page }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/admin');
    await expect(page).toHaveURL('/admin');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await expect(adminNav(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Go to your home' })).toHaveAttribute(
      'href',
      '/app',
    );
  });

  test('sign-up never grants platform access; only an invite does', async ({ page }) => {
    await prepareDemo(page);
    const email = uniqueEmail('no-admin');
    await signUp(page, 'Normal Client', email, 'StrongPass123!');
    await expect(page).toHaveURL('/app');

    await page.goto('/admin');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await expect(adminNav(page)).toHaveCount(0);
  });

  test('wrong password and unknown email give the exact same message', async ({ page }) => {
    await prepareDemo(page);

    await signIn(page, E2E_ACCOUNTS.farzana.email, 'WrongPassword999!');
    const wrongPasswordAlert = page.locator('form [role="alert"]');
    await expect(wrongPasswordAlert).toBeVisible();
    const wrongPasswordMessage = await wrongPasswordAlert.textContent();

    await signIn(page, uniqueEmail('unknown'), 'WrongPassword999!');
    const unknownEmailAlert = page.locator('form [role="alert"]');
    await expect(unknownEmailAlert).toBeVisible();
    const unknownEmailMessage = await unknownEmailAlert.textContent();

    expect(wrongPasswordMessage).toBe('Invalid email or password.');
    expect(unknownEmailMessage).toBe(wrongPasswordMessage);
  });

  test('sign-in rate limit shows a clear message', async ({ page }) => {
    await prepareDemo(page);
    await page.route('**/api/auth/sign-in/email', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'TOO_MANY_REQUESTS', message: 'Too many requests' }),
      }),
    );

    await signIn(page, E2E_ACCOUNTS.farzana.email, E2E_PASSWORD);
    await expect(page.locator('form [role="alert"]')).toHaveText(
      'Too many sign-in attempts. Please wait a minute and try again.',
    );
  });
});
