import { expect, test } from '@playwright/test';
import {
  adminNav,
  clientNav,
  E2E_PASSWORD,
  type PersonaKey,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  signInViaApi,
  storyCampaignId,
} from './support';

// The smoke walk of skeleton A2: every route in the screen map once, as the persona who should
// see it, then the guards. Kept cheap on purpose (one visit per route, redirects checked once
// per case) so CI stays fast; axe runs in shells.spec.ts and sign-in.spec.ts only.

type RouteCase = {
  path: string;
  title: string;
  persona?: PersonaKey;
  shell?: 'client' | 'client-inbox' | 'admin' | 'inbox';
};

const ROUTES: RouteCase[] = [
  { path: '/', title: 'More customers from your Facebook and Instagram ads' },
  { path: '/chat', title: 'Chat with Alias' },
  { path: '/sign-in', title: 'Sign in' },
  { path: '/sign-up', title: 'Create an account' },
  { path: '/app', title: 'Home', persona: 'farzana', shell: 'client' },
  { path: '/app/chat', title: 'Inbox', persona: 'farzana', shell: 'client-inbox' },
  { path: '/app/campaigns', title: 'Campaigns', persona: 'farzana', shell: 'client' },
  { path: '/app/history', title: 'Knowledge and history', persona: 'farzana', shell: 'client' },
  { path: '/app/settings', title: 'Meta ad account', persona: 'farzana', shell: 'client' },
  { path: '/admin', title: 'Dashboard', persona: 'tanvir', shell: 'admin' },
  { path: '/admin/inbox', title: 'Inbox', persona: 'tanvir', shell: 'inbox' },
  { path: '/admin/clients', title: 'Clients', persona: 'tanvir', shell: 'admin' },
  { path: '/admin/planner', title: 'Budget planner', persona: 'tanvir', shell: 'admin' },
  { path: '/admin/studio', title: 'Creative studio', persona: 'tanvir', shell: 'admin' },
  { path: '/admin/publishing', title: 'Publishing queue', persona: 'tanvir', shell: 'admin' },
  {
    path: '/admin/campaigns/campaign-shapla-1',
    // Its heading is the campaign's name (skeleton D), as on the client's campaign page.
    title: 'Shapla Weaves: handloom sarees and scarves',
    persona: 'nusrat',
    shell: 'admin',
  },
  { path: '/admin/staff', title: 'Staff', persona: 'nusrat', shell: 'admin' },
];

/** Every route behind a guard (the `[id]` routes with any id: the guard runs first). */
const GUARDED_PATHS = ROUTES.filter((route) => route.shell)
  .map((route) => route.path)
  .concat('/app/campaigns/any-id', '/admin/briefs/any-id');

test.describe('happy paths', () => {
  for (const { path, title, persona, shell } of ROUTES) {
    test(`${path} shows "${title}"${persona ? ` to ${persona}` : ''}`, async ({ page }) => {
      await prepareDemo(page, persona);
      await page.goto(path);
      await expect(pageHeading(page, title)).toBeVisible();
      if (shell === 'client') await expect(clientNav(page)).toBeVisible();
      if (shell === 'client-inbox') {
        await expect(clientNav(page)).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Return to home' })).toHaveAttribute(
          'href',
          '/app',
        );
      }
      if (shell === 'admin') await expect(adminNav(page)).toBeVisible();
      if (shell === 'inbox') {
        await expect(adminNav(page)).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Return to dashboard' })).toHaveAttribute(
          'href',
          '/admin',
        );
      }
    });
  }

  // The client's campaign exists only from `results_in`, so this one starts there.
  // Its heading is the campaign's name (skeleton B2).
  test('/app/campaigns/[id] shows the client’s own campaign by name', async ({ page }) => {
    const state = await seedCheckpoint(page, 'results_in', { persona: 'farzana' });
    const campaignId = storyCampaignId(state);
    await page.goto(`/app/campaigns/${campaignId}`);
    await expect(
      pageHeading(page, 'Kanchan Bake House: custom cakes and Eid cookie boxes'),
    ).toBeVisible();
    await expect(clientNav(page)).toBeVisible();
  });

  test('/admin/briefs/[id] shows "Brief review" to nusrat for a real brief', async ({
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
          name: `Route Owner ${suffix}`,
          email: `routes-${suffix}@e2e.alias.local`,
          password: E2E_PASSWORD,
        },
      });
      const orgRes = await ctx.request.post('/api/v1/organisations', {
        headers: origin,
        data: { name: `Route Studio ${suffix}` },
      });
      orgId = ((await orgRes.json()) as { organisation: { id: string } }).organisation.id;
      const campRes = await ctx.request.post(`/api/v1/organisations/${orgId}/campaigns`, {
        headers: origin,
        data: { name: `Route Campaign ${suffix}` },
      });
      campaignId = ((await campRes.json()) as { campaign: { id: string } }).campaign.id;
    } finally {
      await ctx.close();
    }

    await signInViaApi(page, 'nusrat');
    await page.request.patch(`/api/v1/organisations/${orgId}/client-facts`, {
      headers: origin,
      data: {
        primaryOffer: 'Craft studio workshop',
        primaryObjective: 'Increase bookings',
        location: 'Banani',
        totalBudget: 1_500_000,
        targetDuration: '14 days',
      },
    });
    const briefRes = await page.request.post(`/api/v1/organisations/${orgId}/briefs`, {
      headers: origin,
      data: { campaignId },
    });
    expect(briefRes.status()).toBe(201);
    const briefId = ((await briefRes.json()) as { brief: { id: string } }).brief.id;

    await page.goto(`/admin/briefs/${briefId}?organisation=${orgId}`);
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
    await expect(adminNav(page)).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('an operator has no Staff item and sees "This page is for admins" on /admin/staff', async ({
    page,
  }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/staff');
    await expect(page.getByText('This page is for admins')).toBeVisible();
    await expect(pageHeading(page, 'Staff')).toHaveCount(0);
    await expect(adminNav(page).getByRole('link', { name: 'Inbox' })).toBeVisible();
    await expect(adminNav(page).getByRole('link', { name: 'Staff' })).toHaveCount(0);
  });

  test('an operator gets "no access" on Shapla Weaves’ campaign too', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/campaigns/campaign-shapla-1');
    await expect(page.getByText("You don't have access to this client")).toBeVisible();
  });

  test('a client opening another business’s campaign sees "no access", worded for a client', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/app/campaigns/campaign-shapla-1');
    await expect(page.getByText("You don't have access to this page")).toBeVisible();
    await expect(page.getByText('Ask an Alias admin')).toHaveCount(0);
    await expect(pageHeading(page, 'Campaign')).toHaveCount(0);
  });

  test('the admin sees the Staff item on /admin/clients', async ({ page }) => {
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin/clients');
    await expect(pageHeading(page, 'Clients')).toBeVisible();
    await expect(adminNav(page).getByRole('link', { name: 'Staff' })).toBeVisible();
  });
});

test.describe('error cases', () => {
  test('signed out, every /app and /admin route goes to /sign-in', async ({ page }) => {
    await prepareDemo(page);
    for (const path of GUARDED_PATHS) {
      await page.goto(path);
      await expect(page, `${path} should redirect`).toHaveURL('/sign-in');
      await expect(pageHeading(page, 'Sign in')).toBeVisible();
    }
  });

  test('a client opening the admin panel is refused', async ({ page }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/admin/inbox');
    await expect(page).toHaveURL('/admin/inbox');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await expect(adminNav(page)).toHaveCount(0);
  });

  test('an operator opening the client area is refused', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/app/campaigns');
    await expect(page).toHaveURL('/app/campaigns');
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await expect(clientNav(page)).toHaveCount(0);
  });

  test('an unknown id inside a shell shows "Page not found" with Go home to the shell’s home', async ({
    page,
  }) => {
    await prepareDemo(page, 'nusrat');
    await page.goto('/admin/clients/no-such-client');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/admin');
  });

  for (const [persona, home] of [
    [undefined, '/'],
    ['farzana', '/app'],
    ['tanvir', '/admin'],
  ] as const) {
    test(`an unknown route returns 404, and Go home leads to ${home}${persona ? ` for ${persona}` : ''}`, async ({
      page,
    }) => {
      await prepareDemo(page, persona);
      const response = await page.goto('/this-route-does-not-exist');
      expect(response?.status()).toBe(404);
      await expect(pageHeading(page, 'Page not found')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', home);
    });
  }
});
