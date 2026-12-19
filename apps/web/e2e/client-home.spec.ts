import { expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD, expectNoAxeViolations, horizontalOverflow, pageHeading } from './support';

// Home (`/app`, B2.4): blank onboarding when the client has no workspace, or the active
// workspace overview backed by `/api/v1/organisations` and `/api/v1/organisations/{id}/campaigns`.

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signUpFreshClient(page: Page, suffix = uniqueSuffix()) {
  const email = `client-home-${suffix}@e2e.alias.local`;
  const name = `Home Client ${suffix}`;
  await page.context().clearCookies();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin: 'http://localhost:3100' },
    data: { name, email, password: E2E_PASSWORD },
  });
  expect(res.ok()).toBe(true);
}

async function createOrgViaApi(page: Page, name: string): Promise<{ id: string; name: string }> {
  const res = await page.request.post('/api/v1/organisations', {
    headers: { origin: 'http://localhost:3100' },
    data: { name },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { organisation: { id: string; name: string } };
  return body.organisation;
}

async function createCampaignViaApi(
  page: Page,
  orgId: string,
  name: string,
): Promise<{ id: string; name: string }> {
  const res = await page.request.post(`/api/v1/organisations/${orgId}/campaigns`, {
    headers: { origin: 'http://localhost:3100' },
    data: { name },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { campaign: { id: string; name: string } };
  return body.campaign;
}

const nextStep = (page: Page) => page.getByRole('region', { name: 'Next step' });

test.describe('happy paths', () => {
  test('a fresh client sees blank onboarding, creates a workspace, and lands on the workspace home', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const orgName = `Bakery Home ${suffix}`;
    await signUpFreshClient(page, suffix);

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Create your first workspace' })).toBeVisible();

    await page.getByLabel('Workspace name').fill(orgName);
    await page.getByRole('button', { name: 'Create workspace' }).click();

    await expect(page.getByText(`Active workspace: ${orgName}`)).toBeVisible();
    await expect(
      nextStep(page).getByRole('heading', { name: 'Create your first campaign' }),
    ).toBeVisible();
    await expect(nextStep(page).getByRole('link', { name: 'Create campaign' })).toBeVisible();
  });

  test('with an active campaign, the next-step card links straight to the campaign workspace', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    const org = await createOrgViaApi(page, `Atelier ${suffix}`);
    const campaign = await createCampaignViaApi(page, org.id, 'Eid Launch');

    await page.goto('/app');
    await expect(
      nextStep(page).getByRole('heading', { name: 'Continue Eid Launch' }),
    ).toBeVisible();
    await expect(page.getByTestId('current-stage-badge')).toHaveText('Brief');
    const openLink = nextStep(page).getByRole('link', { name: 'Open campaign' });
    await expect(openLink).toHaveAttribute('href', `/app/campaigns/${campaign.id}?org=${org.id}`);
  });
});

test.describe('edge cases', () => {
  test('at 375px nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const suffix = uniqueSuffix();
    await signUpFreshClient(page, suffix);
    await createOrgViaApi(page, `Mobile Workspace ${suffix}`);
    await page.goto('/app');
    await expect(nextStep(page).getByRole('link', { name: 'Create campaign' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const suffix = uniqueSuffix();
      await signUpFreshClient(page, suffix);
      await createOrgViaApi(page, `Accessible Workspace ${suffix}`);
      await page.goto('/app');
      await expect(nextStep(page).getByRole('link', { name: 'Create campaign' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('visiting /app?org=<unknown> shows Page not found', async ({ page }) => {
    await signUpFreshClient(page);
    await createOrgViaApi(page, `Owned Workspace ${uniqueSuffix()}`);
    await page.goto('/app?org=99999999-9999-4999-8999-999999999999');
    await expect(pageHeading(page, 'Page not found')).toBeVisible();
  });
});
