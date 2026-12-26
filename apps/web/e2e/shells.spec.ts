import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  adminNav,
  campaignNav,
  clientNav,
  collectConsoleProblems,
  E2E_PASSWORD,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
  startAs,
  WCAG_22_AA,
} from './support';

// The unified top-bar + horizontal tab shell (D15) for both client (`/app/*`, max-w-5xl) and
// admin (`/admin/*`, max-w-6xl): navigation, current page, workspace switcher, persona menu,
// mobile Sheet (< md), tablet inline tabs (768px), queue layout (lg+), axe and hydration.

const CLIENT_PATHS = ['/app', '/app/chat', '/app/campaigns', '/app/history', '/app/settings'];

const ADMIN_PATHS = [
  '/admin',
  '/admin/inbox',
  '/admin/clients',
  '/admin/planner',
  '/admin/studio',
  '/admin/publishing',
  '/admin/staff',
];

test.describe('happy paths', () => {
  test('the client top bar has four items and Campaign opens the Campaign sections sidebar', async ({
    page,
  }) => {
    await startAs(page, 'farzana');
    await page.goto('/app');
    await expect(
      page.getByRole('button', { name: 'Account menu for Farzana Akter' }),
    ).toBeVisible();
    await expect(clientNav(page).getByRole('link')).toHaveText([
      'Home',
      'Inbox',
      'Campaign',
      'Settings',
    ]);
    await expect(campaignNav(page)).toHaveCount(0);

    await clientNav(page).getByRole('link', { name: 'Campaign' }).click();
    await expect(page).toHaveURL('/app/campaigns');
    await expect(pageHeading(page, 'Campaigns')).toBeVisible();
    await expect(campaignNav(page)).toHaveCount(0);

    // History keeps CampaignNav when visited directly.
    await page.goto('/app/history');
    await expect(campaignNav(page).getByRole('link')).toHaveText(['Campaigns', 'History']);
    await expect(pageHeading(page, 'Knowledge and history')).toBeVisible();
    await expect(clientNav(page).getByRole('link', { name: 'Campaign' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(campaignNav(page).getByRole('link', { name: 'History' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(clientNav(page).getByRole('link', { name: 'Home' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  test('the campaigns screen loads cleanly for a signed-in client without an inner sidebar', async ({
    page,
  }) => {
    await startAs(page, 'farzana');
    await page.goto('/app/campaigns');
    await expect(pageHeading(page, 'Campaigns')).toBeVisible();
    await expect(campaignNav(page)).toHaveCount(0);
  });

  test('the admin top tabs move between sections, omit the workspace switcher, and show Staff only to admins', async ({
    page,
    browser,
  }) => {
    await startAs(page, 'tanvir');
    await page.goto('/admin');
    await expect(page.getByRole('button', { name: /^Workspace:/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Account menu for Tanvir Hasan' })).toBeVisible();
    await expect(adminNav(page).getByRole('link', { name: 'Staff' })).toHaveCount(0);

    await adminNav(page).getByRole('link', { name: 'Planner' }).click();
    await expect(pageHeading(page, 'Budget planner')).toBeVisible();
    await expect(adminNav(page).getByRole('link', { name: 'Planner' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(adminNav(page).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute(
      'aria-current',
    );

    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await startAs(admin, 'nusrat');
    await admin.goto('/admin');
    await expect(adminNav(admin).getByRole('link', { name: 'Staff' })).toBeVisible();
    await adminContext.close();
  });

  test('the sidebar holds the theme toggle, and the staff menu links to the design system', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await startAs(page, 'tanvir');
    await page.goto('/admin');
    const sidebar = page.getByRole('complementary');
    await expect(sidebar.getByRole('radio', { name: 'System' })).toBeChecked();
    await sidebar
      .locator('label')
      .filter({ has: page.getByRole('radio', { name: 'Dark' }) })
      .click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await page.getByRole('button', { name: 'Account menu for Tanvir Hasan' }).click();
    await page.getByRole('menuitem', { name: 'Design system' }).click();
    await expect(page).toHaveURL('/design');
    await expect(pageHeading(page, 'Design system')).toBeVisible();
  });

  test('Sign out in the persona menu signs out and leads to /sign-in', async ({ page }) => {
    await startAs(page, 'tanvir');
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Account menu for Tanvir Hasan' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/sign-in');
    await expect(pageHeading(page, 'Sign in')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('a client’s menu has no design system link', async ({ page }) => {
    await startAs(page, 'farzana');
    await page.goto('/app');
    await page.getByRole('button', { name: 'Account menu for Farzana Akter' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Settings', 'Sign out']);
  });

  test('Campaign sections nav does not appear on Home, Chat or Settings', async ({ page }) => {
    await startAs(page, 'farzana');
    for (const path of ['/app', '/app/chat', '/app/settings']) {
      await page.goto(path);
      await expect(campaignNav(page)).toHaveCount(0);
    }
  });

  test('a section stays current on its detail page, while /admin matches exact only', async ({
    page,
  }) => {
    await startAs(page, 'tanvir');
    await page.goto('/admin/clients/no-such-client');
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
    await startAs(page, 'farzana');
    for (const path of CLIENT_PATHS) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    }

    await expect(clientNav(page)).toBeHidden();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const sheet = page.getByRole('dialog', { name: 'Navigation' });
    await expect(sheet.getByRole('radio', { name: 'System' })).toBeChecked();
    await expect(sheet.getByRole('link')).toHaveText(['Home', 'Inbox', 'Campaign', 'Settings']);
    await sheet.getByRole('link', { name: 'Campaign' }).click();
    await expect(page).toHaveURL('/app/campaigns');
    await expect(sheet).toBeHidden();
    await expect(campaignNav(page)).toHaveCount(0);
  });

  test('at 375px the admin navigation opens in a Sheet and no admin route scrolls sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await startAs(page, 'nusrat');
    for (const path of ADMIN_PATHS) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    }

    await expect(adminNav(page)).toBeHidden();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const sheet = page.getByRole('dialog', { name: 'Admin navigation' });
    await expect(sheet.getByRole('link', { name: 'Staff' })).toBeVisible();
    await sheet.getByRole('link', { name: 'Inbox' }).click();
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(sheet).toBeHidden();
  });

  test('at 768px (md) the admin sidebar shows inline with no page overflow', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 800 });
    await startAs(page, 'nusrat');
    await page.goto('/admin/planner');
    await expect(adminNav(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeHidden();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('the client shell and /sign-in hydrate with no console errors or warnings', async ({
    page,
  }) => {
    const problems = collectConsoleProblems(page);
    await startAs(page, 'farzana');
    await page.goto('/app/campaigns');
    await expect(pageHeading(page, 'Campaigns')).toBeVisible();
    await page.getByRole('button', { name: 'Account menu for Farzana Akter' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/sign-in');
    await expect(pageHeading(page, 'Sign in')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('the admin shell, with and without an [id] check, hydrates with no console problems', async ({
    page,
    browser,
  }) => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const origin = { origin: 'http://localhost:3100' };
    const ctx = await browser.newContext();
    let orgId = '';
    let campaignId = '';
    try {
      await ctx.request.post('/api/auth/sign-up/email', {
        headers: origin,
        data: {
          name: `Shell Owner ${suffix}`,
          email: `shells-${suffix}@e2e.alias.local`,
          password: E2E_PASSWORD,
        },
      });
      const orgRes = await ctx.request.post('/api/v1/organisations', {
        headers: origin,
        data: { name: `Shell Studio ${suffix}` },
      });
      orgId = ((await orgRes.json()) as { organisation: { id: string } }).organisation.id;
      const campRes = await ctx.request.post(`/api/v1/organisations/${orgId}/campaigns`, {
        headers: origin,
        data: { name: `Shell Campaign ${suffix}` },
      });
      campaignId = ((await campRes.json()) as { campaign: { id: string } }).campaign.id;
    } finally {
      await ctx.close();
    }

    await signInViaApi(page, 'nusrat');
    await page.request.patch(`/api/v1/organisations/${orgId}/client-facts`, {
      headers: origin,
      data: {
        primaryOffer: 'Artisan product bundle',
        primaryObjective: 'Drive inbox inquiries',
        location: 'Gulshan',
        totalBudget: 2_000_000,
        targetDuration: '14 days',
      },
    });
    const briefRes = await page.request.post(`/api/v1/organisations/${orgId}/briefs`, {
      headers: origin,
      data: { campaignId },
    });
    expect(briefRes.status()).toBe(201);
    const briefId = ((await briefRes.json()) as { brief: { id: string } }).brief.id;

    const problems = collectConsoleProblems(page);
    await startAs(page, 'nusrat');
    await page.goto('/admin');
    await expect(pageHeading(page, 'Dashboard')).toBeVisible();
    await page.goto(`/admin/briefs/${briefId}?organisation=${orgId}`);
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('Tab goes through the admin sidebar from the wordmark into the nav', async ({ page }) => {
    await startAs(page, 'nusrat');
    await page.goto('/admin');
    await expect(adminNav(page)).toBeVisible();
    await page.getByRole('complementary').getByRole('link', { name: 'Alias' }).focus();
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('complementary').getByRole('button', { name: 'Admin' }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(adminNav(page).getByRole('link', { name: 'Dashboard' })).toBeFocused();
  });

  for (const theme of ['light', 'dark'] as const) {
    for (const [persona, path, title] of [
      ['farzana', '/app', 'Home'],
      ['farzana', '/app/campaigns', 'Campaigns'],
      ['nusrat', '/admin', 'Dashboard'],
    ] as const) {
      test(`axe finds no WCAG 2.2 AA violations on ${path} in the ${theme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        await startAs(page, persona);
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
    await startAs(page, 'farzana');
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Account menu for Farzana Akter' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/sign-in');
    await page.goto('/app/settings');
    await expect(page).toHaveURL('/sign-in');
  });
});
