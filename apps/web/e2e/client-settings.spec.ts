import { expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD, expectNoAxeViolations, horizontalOverflow, pageHeading } from './support';

// `/app/settings` (Issue #182): real API Meta connection (simulated consent + manual inputs),
// business rename (`PATCH /api/v1/organisations/{id}`), and Better Auth profile update.

const ORIGIN = { origin: 'http://localhost:3100' };
const dialog = (page: Page) => page.getByRole('dialog');
const metaCard = (page: Page) => page.getByRole('region', { name: 'Meta ad account' });
const switcherTrigger = (page: Page) =>
  page.getByRole('button', { name: /^Workspace:/ }).locator('visible=true');

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpClient(
  page: Page,
  suffix = uniqueSuffix(),
): Promise<{ email: string; name: string }> {
  const email = `settings-${suffix}@e2e.alias.local`;
  const name = `Owner ${suffix}`;
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: ORIGIN,
    data: { name, email, password: E2E_PASSWORD },
  });
  expect(res.ok()).toBe(true);
  return { email, name };
}

async function signInWithEmail(page: Page, email: string): Promise<void> {
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-in/email', {
    headers: ORIGIN,
    data: { email, password: E2E_PASSWORD },
  });
  expect(res.ok()).toBe(true);
}

async function createOrgViaApi(page: Page, name: string): Promise<{ id: string; name: string }> {
  const res = await page.request.post('/api/v1/organisations', {
    headers: ORIGIN,
    data: { name },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { organisation: { id: string; name: string } };
  return body.organisation;
}

async function connectMetaThroughUi(
  page: Page,
  input: { adAccountName: string; adAccountId: string; pageName: string },
) {
  await page.getByRole('button', { name: 'Connect Meta', exact: true }).click();
  await expect(dialog(page).getByText('Alias will manage ads on your ad account.')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Continue' }).click();
  await dialog(page).getByLabel('Ad account name').fill(input.adAccountName);
  await dialog(page).getByLabel('Ad account ID').fill(input.adAccountId);
  await dialog(page).getByLabel('Facebook Page name').fill(input.pageName);
  await dialog(page).getByRole('button', { name: 'Connect', exact: true }).click();
}

test.describe('happy paths', () => {
  test('owner connects Meta, reloads, sees it in another browser context, and disconnects', async ({
    page,
    browser,
  }) => {
    const suffix = uniqueSuffix();
    const creds = await signUpClient(page, suffix);
    const org = await createOrgViaApi(page, `Bake House ${suffix}`);

    await page.goto('/app/settings');
    await expect(pageHeading(page, 'Meta ad account')).toBeVisible();
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();

    await connectMetaThroughUi(page, {
      adAccountName: 'Kanchan Ads Account',
      adAccountId: 'act_2026122401',
      pageName: 'Kanchan Bake House Page',
    });

    await expect(page.getByText('Meta connected.')).toBeVisible();
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Ads Account')).toBeVisible();
    await expect(metaCard(page).getByText('act_2026122401')).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Bake House Page')).toBeVisible();

    // API confirms real persistence in Postgres.
    const apiRes = await page.request.get(`/api/v1/organisations/${org.id}/meta-connection`);
    expect(apiRes.status()).toBe(200);
    const apiBody = (await apiRes.json()) as {
      status: string;
      adAccountName: string;
      adAccountId: string;
      pageName: string;
    };
    expect(apiBody).toMatchObject({
      status: 'connected',
      adAccountName: 'Kanchan Ads Account',
      adAccountId: 'act_2026122401',
      pageName: 'Kanchan Bake House Page',
    });

    // Survives reload in the same browser.
    await page.reload();
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    await expect(metaCard(page).getByText('Kanchan Ads Account')).toBeVisible();

    // Survives in a fresh browser context (no shared localStorage/sessionStorage).
    const otherContext = await browser.newContext();
    try {
      const otherPage = await otherContext.newPage();
      await signInWithEmail(otherPage, creds.email);
      await otherPage.goto('/app/settings');
      await expect(otherPage.getByText('Connected', { exact: true })).toBeVisible();
      await expect(metaCard(otherPage).getByText('Kanchan Ads Account')).toBeVisible();
    } finally {
      await otherContext.close();
    }

    // Disconnect returns to Not connected and persists across reload.
    await page.getByRole('button', { name: 'Disconnect Meta' }).click();
    await dialog(page).getByRole('button', { name: 'Disconnect', exact: true }).click();
    await expect(page.getByText('Meta ad account disconnected.')).toBeVisible();
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();
  });

  test('owner renames the business and the new name shows in the workspace switcher', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    await createOrgViaApi(page, `Old Bakery ${suffix}`);
    const renamed = `Renamed Atelier ${suffix}`;

    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Business details' }).click();
    await expect(pageHeading(page, 'Business details')).toBeVisible();

    const businessCard = page.getByRole('region', { name: 'Business details' });
    await businessCard.getByLabel('Business name').fill(renamed);
    await businessCard.getByRole('button', { name: 'Save changes' }).click();

    await expect(page.getByText('Business name updated.')).toBeVisible();
    await expect(switcherTrigger(page)).toContainText(renamed);

    await page.reload();
    await expect(switcherTrigger(page)).toContainText(renamed);
  });

  test('profile shows real name and email and updates name via Better Auth', async ({ page }) => {
    const suffix = uniqueSuffix();
    const creds = await signUpClient(page, suffix);
    await createOrgViaApi(page, `Profile Studio ${suffix}`);
    const updatedName = `Updated Owner ${suffix}`;

    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Your profile' }).click();
    await expect(pageHeading(page, 'Your profile')).toBeVisible();

    const profile = page.getByRole('region', { name: 'Your profile' });
    await expect(profile.getByLabel('Full name')).toHaveValue(creds.name);
    await expect(profile.getByLabel('Email')).toHaveValue(creds.email);
    await expect(profile.getByLabel('Email')).toBeDisabled();

    await profile.getByLabel('Full name').fill(updatedName);
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile updated.')).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: 'Your profile' }).click();
    await expect(profile.getByLabel('Full name')).toHaveValue(updatedName);
  });
});

test.describe('edge cases', () => {
  test('switching workspace shows each workspace’s own Meta connection', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    const orgA = await createOrgViaApi(page, `Alpha Bakery ${suffix}`);
    const orgB = await createOrgViaApi(page, `Beta Crafts ${suffix}`);

    await page.goto(`/app/settings?org=${orgA.id}`);
    await connectMetaThroughUi(page, {
      adAccountName: 'Alpha Ad Account',
      adAccountId: 'act_alpha_01',
      pageName: 'Alpha Page',
    });
    await expect(metaCard(page).getByText('Alpha Ad Account')).toBeVisible();

    await switcherTrigger(page).click();
    await page.getByRole('menuitemradio', { name: orgB.name }).click();
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();
    await expect(metaCard(page).getByText('Alpha Ad Account')).toHaveCount(0);

    await switcherTrigger(page).click();
    await page.getByRole('menuitemradio', { name: orgA.name }).click();
    await expect(metaCard(page).getByText('Alpha Ad Account')).toBeVisible();
  });

  test('long and Bangla (Unicode) business names render without horizontal overflow at 375px', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    await createOrgViaApi(page, `Temp Name ${suffix}`);
    const banglaName = `কাঞ্চন বেক হাউস — ধানমন্ডি প্রিমিয়াম কেক ও ক্যাটারিং স্টুডিও ${suffix}`;

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Business details' }).click();

    const businessCard = page.getByRole('region', { name: 'Business details' });
    await businessCard.getByLabel('Business name').fill(banglaName);
    await businessCard.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Business name updated.')).toBeVisible();
    await expect(switcherTrigger(page)).toContainText(banglaName);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('Back returns to the consent step in Connect Meta dialog', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    await createOrgViaApi(page, `Back Step ${suffix}`);

    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await dialog(page).getByRole('button', { name: 'Continue' }).click();
    await dialog(page).getByRole('button', { name: 'Back' }).click();
    await expect(dialog(page).getByText('Alias will manage ads on your ad account.')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const suffix = uniqueSuffix();
      await signUpClient(page, suffix);
      await createOrgViaApi(page, `Axe Bakery ${suffix}`);

      await page.goto('/app/settings');
      await expect(pageHeading(page, 'Meta ad account')).toBeVisible();
      await expectNoAxeViolations(page);

      await page.getByRole('button', { name: 'Connect Meta' }).click();
      await expect(dialog(page)).toBeVisible();
      // Wait for Radix dialog/overlay opening animations so axe does not measure mid-fade contrast.
      await dialog(page).evaluate(async (el) => {
        const animations = el.ownerDocument.getAnimations({ subtree: true });
        await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
      });
      await expect(dialog(page)).toHaveCSS('opacity', '1');
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('API failure shows an error with retry and keeps the typed values', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    const org = await createOrgViaApi(page, `Retry Bakery ${suffix}`);

    // Fail the first connect Meta POST, then allow retry to succeed.
    let failConnect = true;
    await page.route(`**/api/v1/organisations/${org.id}/meta-connection/connect`, async (route) => {
      if (failConnect) {
        failConnect = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/app/settings');
    await connectMetaThroughUi(page, {
      adAccountName: 'Persisted Ad Account',
      adAccountId: 'act_retry_99',
      pageName: 'Persisted Page',
    });

    await expect(dialog(page).getByRole('alert')).toContainText("Meta wasn't connected.");
    await expect(dialog(page).getByLabel('Ad account name')).toHaveValue('Persisted Ad Account');
    await expect(dialog(page).getByLabel('Ad account ID')).toHaveValue('act_retry_99');
    await expect(dialog(page).getByLabel('Facebook Page name')).toHaveValue('Persisted Page');

    await dialog(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Meta connected.')).toBeVisible();
    await expect(metaCard(page).getByText('Persisted Ad Account')).toBeVisible();

    // Fail the first business rename PATCH, verify typed name stays, then retry succeeds.
    let failRename = true;
    await page.route(`**/api/v1/organisations/${org.id}`, async (route) => {
      if (route.request().method() === 'PATCH' && failRename) {
        failRename = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Business details' }).click();
    const businessCard = page.getByRole('region', { name: 'Business details' });
    const nextName = `Retried Bakery ${suffix}`;
    await businessCard.getByLabel('Business name').fill(nextName);
    await businessCard.getByRole('button', { name: 'Save changes' }).click();

    await expect(businessCard.getByRole('alert')).toContainText(
      'Could not save the business name.',
    );
    await expect(businessCard.getByLabel('Business name')).toHaveValue(nextName);

    await businessCard.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Business name updated.')).toBeVisible();
    await expect(switcherTrigger(page)).toContainText(nextName);
  });

  test('a plain member cannot connect Meta in the UI or through the API', async ({ page }) => {
    await signInWithEmail(page, 'member@e2e.alias.local');

    const orgsRes = await page.request.get('/api/v1/organisations?page=1&limit=10');
    expect(orgsRes.status()).toBe(200);
    const orgsBody = (await orgsRes.json()) as { items: { id: string; name: string }[] };
    const memberOrg = orgsBody.items.find((o) => o.name === 'Member Test Studio');
    if (!memberOrg) throw new Error('Seeded Member Test Studio organisation not found');

    await page.goto(`/app/settings?org=${memberOrg.id}`);
    await expect(pageHeading(page, 'Meta ad account')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect Meta', exact: true })).toBeDisabled();
    await expect(
      page.getByText('Only workspace owners can connect or disconnect the Meta ad account.'),
    ).toBeVisible();

    // Direct API call is also rejected with 403.
    const apiRes = await page.request.post(
      `/api/v1/organisations/${memberOrg.id}/meta-connection/connect`,
      {
        headers: ORIGIN,
        data: {
          adAccountName: 'Unauthorized Account',
          adAccountId: 'act_403',
          pageName: 'Unauthorized Page',
        },
      },
    );
    expect(apiRes.status()).toBe(403);
  });

  test('cancelling the consent connects nothing', async ({ page }) => {
    const suffix = uniqueSuffix();
    await signUpClient(page, suffix);
    await createOrgViaApi(page, `Cancel Bakery ${suffix}`);

    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Connect Meta' }).click();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText('Not connected', { exact: true })).toBeVisible();
  });
});
