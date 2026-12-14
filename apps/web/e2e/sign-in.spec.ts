import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { adminNav, clientNav, pageHeading, prepareDemo, WCAG_22_AA } from './support';

// /sign-in: by email and Continue (the one test that signs in through the form), or by the
// persona list; the inline error for an email no persona has; axe in both themes.

const emailField = (page: Page) => page.getByRole('textbox', { name: 'Email' });

async function signInByEmail(page: Page, email: string) {
  await emailField(page).fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
}

test.describe('happy paths', () => {
  test('each persona signs in by email and lands on their home', async ({ page }) => {
    await prepareDemo(page);
    for (const [email, home] of [
      ['farzana@kanchanbakehouse.example', '/app'],
      ['tanvir@alias.example', '/admin'],
      ['nusrat@alias.example', '/admin'],
    ] as const) {
      await page.goto('/sign-in');
      await expect(page.getByRole('button', { name: /Sign in as/ })).toHaveCount(3);
      await signInByEmail(page, email);
      await expect(page).toHaveURL(home);
      await expect(home === '/app' ? clientNav(page) : adminNav(page)).toBeVisible();
    }
  });

  test('the persona list signs in as each persona', async ({ page }) => {
    await prepareDemo(page);
    for (const [name, role, home] of [
      ['Farzana Akter', 'Client', '/app'],
      ['Tanvir Hasan', 'Operator', '/admin'],
      ['Nusrat Jahan', 'Admin', '/admin'],
    ] as const) {
      await page.goto('/sign-in');
      await page.getByRole('button', { name: `Sign in as ${name}` }).click();
      await expect(page).toHaveURL(home);
      await expect(page.getByRole('combobox', { name: 'View as' })).toHaveText(role);
    }
  });

  test('new client owners sign in by typed email and see their /app state while Sign in as stays 3', async ({
    page,
  }) => {
    await prepareDemo(page);
    for (const [email, heading] of [
      ['tariq@padmapottery.example', 'Chat with Alias about your first campaign'],
      ['kamrul@sreemangalleaf.example', 'The Alias team is preparing your brief'],
      ['nadia@karnafulileather.example', 'The Alias team is preparing your brief'],
      ['samira@bananibotanicals.example', 'Your brief is ready to review'],
      ['fahim@uttarafitwear.example', 'The Alias team is preparing your budget plan'],
      ['mahmud@gazipurnursery.example', 'The Alias team is preparing your creatives'],
    ] as const) {
      await page.goto('/sign-in');
      await expect(page.getByRole('button', { name: /Sign in as/ })).toHaveCount(3);
      await signInByEmail(page, email);
      await expect(page).toHaveURL('/app');
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      if (email === 'nadia@karnafulileather.example') {
        await page.goto('/app/campaigns?org=org-karnafuli-leather&step=brief');
        await expect(page.getByText('The Alias team is preparing this')).toBeVisible();
        await expect(page.getByRole('region', { name: 'Version 1' })).toContainText(
          'Please highlight our lifetime stitch warranty and add Chattogram pickup.',
        );
      }
    }
  });
});

test.describe('edge cases', () => {
  test('the email is matched without case or surrounding spaces', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/sign-in');
    await signInByEmail(page, '  Tanvir@Alias.EXAMPLE ');
    await expect(page).toHaveURL('/admin');
  });

  test('Enter in the email field submits the form', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/sign-in');
    await emailField(page).fill('nusrat@alias.example');
    await emailField(page).press('Enter');
    await expect(page).toHaveURL('/admin');
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on /sign-in (with the error showing) in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await prepareDemo(page);
      await page.goto('/sign-in');
      await expect(page.getByRole('button', { name: /Sign in as/ })).toHaveCount(3);
      await signInByEmail(page, 'nobody@example.com');
      await expect(page.getByText('No demo account uses this email.')).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(results.violations).toEqual([]);
    });

    test(`axe finds no WCAG 2.2 AA violations on the 404 page in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await prepareDemo(page);
      await page.goto('/no-such-page');
      await expect(pageHeading(page, 'Page not found')).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});

test.describe('error cases', () => {
  test('an email no persona has shows an inline error tied to the field', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/sign-in');
    await signInByEmail(page, 'rashed@example.com');
    await expect(page).toHaveURL('/sign-in');
    await expect(emailField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(emailField(page)).toHaveAccessibleDescription(
      'No demo account uses this email. Pick one of the personas below.',
    );

    // Typing again clears the error.
    await emailField(page).fill('t');
    await expect(emailField(page)).toHaveAttribute('aria-invalid', 'false');
  });

  test('an empty email asks for one and signs nobody in', async ({ page }) => {
    await prepareDemo(page);
    await page.goto('/sign-in');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Enter an email address.')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'View as' })).toHaveText('Signed out');
  });
});
