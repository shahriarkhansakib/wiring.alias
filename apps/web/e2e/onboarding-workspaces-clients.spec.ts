import { expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  signInViaApi,
} from './support';

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpFreshClient(
  page: Page,
  suffix = uniqueSuffix(),
): Promise<{ email: string; name: string }> {
  const email = `client-b24-${suffix}@e2e.alias.local`;
  const name = `Client ${suffix}`;
  await page.context().clearCookies();
  const response = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin: 'http://localhost:3100' },
    data: { name, email, password: E2E_PASSWORD },
  });
  expect(response.ok(), `sign-up failed with ${response.status()}`).toBe(true);
  return { email, name };
}

async function createOrgViaApi(page: Page, name: string): Promise<{ id: string; name: string }> {
  const response = await page.request.post('/api/v1/organisations', {
    headers: { origin: 'http://localhost:3100' },
    data: { name },
  });
  expect(response.status()).toBe(201);
  const body = (await response.json()) as { organisation: { id: string; name: string } };
  return body.organisation;
}

/** Returns the visible WorkspaceSwitcher button (desktop sidebar on md+, mobile header below md). */
function switcherTrigger(page: Page) {
  return page.getByRole('button', { name: /^Workspace:/ }).locator('visible=true');
}

test.describe('happy paths', () => {
  test('a fresh user creates their first workspace from blank onboarding and sees it in the switcher', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const workspaceName = `Kanchan Atelier ${suffix}`;
    await signUpFreshClient(page, suffix);

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Create your first workspace' })).toBeVisible();

    await page.getByLabel('Workspace name').fill(workspaceName);
    await page.getByRole('button', { name: 'Create workspace' }).click();

    await expect(page.getByText(`Active workspace: ${workspaceName}`)).toBeVisible();
    await expect(switcherTrigger(page)).toContainText(workspaceName);

    await switcherTrigger(page).click();
    await expect(page.getByRole('menuitemradio', { name: workspaceName })).toBeChecked();
  });

  test('client can create a second workspace from the switcher and switch between them', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const first = await createOrgViaApi(page, `First Studio ${suffix}`);
    const secondName = `Second Kitchen ${suffix}`;

    await page.goto('/app');
    await expect(page.getByText(`Active workspace: ${first.name}`)).toBeVisible();

    await switcherTrigger(page).click();
    await page.getByRole('menuitem', { name: 'Create workspace' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Workspace name').fill(secondName);
    await dialog.getByRole('button', { name: 'Create workspace' }).click();

    await expect(page.getByText(`Active workspace: ${secondName}`)).toBeVisible();

    await switcherTrigger(page).click();
    await page.getByRole('menuitemradio', { name: first.name }).click();
    await expect(page.getByText(`Active workspace: ${first.name}`)).toBeVisible();
  });

  test('every admin sees all created client organisations on /admin/clients and can open client detail', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Dhaka Florals ${suffix}`);

    await signInViaApi(page, 'tanvir');
    await page.goto('/admin/clients');
    await expect(pageHeading(page, 'Clients')).toBeVisible();
    const orgLink = page.getByRole('link', { name: org.name, exact: true });
    await expect(orgLink).toBeVisible();

    await orgLink.click();
    await expect(page).toHaveURL(`/admin/clients/${org.id}`);
    await expect(pageHeading(page, org.name)).toBeVisible();
    await expect(page.getByText('No campaigns yet')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('creating the fifth workspace works and the sixth shows the limit message', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    for (let i = 1; i <= 4; i += 1) {
      await createOrgViaApi(page, `Brand ${i} ${suffix}`);
    }

    await page.goto('/app');
    await switcherTrigger(page).click();
    await page.getByRole('menuitem', { name: 'Create workspace' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Workspace name').fill(`Brand 5 ${suffix}`);
    await dialog.getByRole('button', { name: 'Create workspace' }).click();

    await expect(page.getByText(`Active workspace: Brand 5 ${suffix}`)).toBeVisible();

    // Opening the switcher now shows the 5-workspace limit message instead of "Create workspace".
    await switcherTrigger(page).click();
    await expect(page.getByRole('menuitem', { name: 'Create workspace' })).toHaveCount(0);
    await expect(page.getByText("You've reached the maximum of 5 workspaces.")).toBeVisible();

    // Backend also enforces the 5-organisation cap with 409.
    const sixth = await page.request.post('/api/v1/organisations', {
      headers: { origin: 'http://localhost:3100' },
      data: { name: `Brand 6 ${suffix}` },
    });
    expect(sixth.status()).toBe(409);
  });

  test('long and Unicode workspace names render without breaking the layout at 375px', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const unicodeName = `কাঞ্চন বেক হাউস — ধানমন্ডি প্রিমিয়াম কেক ও ক্যাটারিং স্টুডিও ${suffix}`;
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, unicodeName);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app');
    await expect(page.getByText(`Active workspace: ${unicodeName}`)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await signInViaApi(page, 'nusrat');
    await page.goto(`/admin/clients/${org.id}`);
    await expect(pageHeading(page, unicodeName)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('/admin/clients shows an empty state when there are no organisations', async ({ page }) => {
    await signInViaApi(page, 'nusrat');
    await page.route('**/api/v1/organisations?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [],
          pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
        }),
      });
    });

    await page.goto('/admin/clients');
    await expect(page.getByText('No clients yet')).toBeVisible();
  });

  test('network failure on /app and /admin/clients shows the error state with working retry', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Retry Bakery ${suffix}`);

    let failClient = true;
    await page.route('**/api/v1/organisations?*', async (route) => {
      if (failClient) {
        failClient = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/app');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).first().click();
    await expect(page.getByText(`Active workspace: ${org.name}`)).toBeVisible();

    await signInViaApi(page, 'nusrat');
    let failAdmin = true;
    await page.route('**/api/v1/organisations?*', async (route) => {
      if (failAdmin) {
        failAdmin = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin/clients');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: org.name, exact: true })).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on onboarding, /app, and /admin/clients in ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const suffix = uniqueSuffix();
      await signUpFreshClient(page, suffix);

      await page.goto('/app');
      await expect(
        page.getByRole('heading', { name: 'Create your first workspace' }),
      ).toBeVisible();
      await expectNoAxeViolations(page);

      const org = await createOrgViaApi(page, `Axe Studio ${suffix}`);
      await page.reload();
      await expect(page.getByText(`Active workspace: ${org.name}`)).toBeVisible();
      await expectNoAxeViolations(page);

      await signInViaApi(page, 'nusrat');
      await page.goto('/admin/clients');
      await expect(page.getByRole('link', { name: org.name, exact: true })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test("a client visiting an organisation id they don't belong to sees not-found and gets 404 from the API", async ({
    page,
    context,
  }) => {
    const otherPage = await context.newPage();
    let otherOrgId: string;
    try {
      await signUpFreshClient(otherPage);
      const otherOrg = await createOrgViaApi(otherPage, `Private Org ${uniqueSuffix()}`);
      otherOrgId = otherOrg.id;
    } finally {
      await otherPage.close();
    }

    await signUpFreshClient(page);
    await createOrgViaApi(page, `My Org ${uniqueSuffix()}`);

    // Direct API check returns 404 (cross-tenant isolation).
    const apiRes = await page.request.get(`/api/v1/organisations/${otherOrgId}`);
    expect(apiRes.status()).toBe(404);

    // Visiting /app?org=<otherOrgId> shows Page not found.
    await page.goto(`/app?org=${otherOrgId}`);
    await expect(pageHeading(page, 'Page not found')).toBeVisible();

    // Visiting /admin/clients/<otherOrgId> as a client is blocked by the admin role guard.
    await page.goto(`/admin/clients/${otherOrgId}`);
    await expect(page.getByRole('link', { name: 'Go to your home' })).toBeVisible();
  });

  test('an admin visiting an unknown or malformed client id sees Page not found', async ({
    page,
  }) => {
    await signInViaApi(page, 'nusrat');

    await page.goto('/admin/clients/99999999-9999-4999-8999-999999999999');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();

    await page.goto('/admin/clients/not-a-uuid');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
  });

  test('submitting a blank workspace name in onboarding shows an inline validation error', async ({
    page,
  }) => {
    await signUpFreshClient(page);
    await page.goto('/app');
    await page.getByLabel('Workspace name').fill('   ');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'Enter a workspace name.',
    );
  });
});
