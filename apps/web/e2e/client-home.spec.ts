import type { CheckpointId } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import {
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  SESSION_STORAGE_KEY,
  seedCheckpoint,
  signInViaApi,
  storyCampaignId,
} from './support';

// Home (`/app`, skeleton B1): the Stepper (D13) and the one next-action card at each stage.
// Every test starts from a checkpoint seeded before the page loads (amendment A1 on #11).

const nextStep = (page: Page) => page.getByRole('region', { name: 'Next step' });
const currentStep = (page: Page) => page.getByTestId('current-stage-badge');

/** AC 2: the card and its link at each checkpoint where the client has something to do. */
const CLIENT_ACTIONS: {
  checkpoint: CheckpointId;
  step: string;
  title: string;
  link: string;
  href: string | 'campaign';
}[] = [
  {
    checkpoint: 'brief_in_client_review',
    step: 'Brief',
    title: 'Your brief is ready to review',
    link: 'Review your brief',
    href: `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=brief`,
  },
  {
    checkpoint: 'plan_in_client_review',
    step: 'Budget plan',
    title: 'Your budget plan is ready to review',
    link: 'Review your budget plan',
    href: `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=plan`,
  },
  {
    checkpoint: 'creatives_in_client_review',
    step: 'Creatives',
    title: 'Your creatives are ready to review',
    link: 'Review your creatives',
    href: `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=creatives`,
  },
  {
    checkpoint: 'creatives_approved',
    step: 'Connect Meta',
    title: 'Connect your Meta ad account',
    link: 'Connect Meta',
    href: '/app/settings',
  },
  {
    checkpoint: 'results_in',
    step: 'Results',
    title: 'Your results are in',
    link: 'See your results',
    href: 'campaign',
  },
];

test.describe('happy paths', () => {
  for (const { checkpoint, step, title, link, href } of CLIENT_ACTIONS) {
    test(`at ${checkpoint}: "${title}" links to its page`, async ({ page }) => {
      const state = await seedCheckpoint(page, checkpoint, { persona: 'farzana' });
      await page.goto('/app');
      await expect(nextStep(page).getByRole('heading', { name: title })).toBeVisible();
      await expect(currentStep(page)).toContainText(step);

      // Exactly one link in the card: the primary action.
      const links = nextStep(page).getByRole('link');
      await expect(links).toHaveText([link]);
      const expectedHref = href === 'campaign' ? `/app/campaigns/${storyCampaignId(state)}` : href;
      await expect(links).toHaveAttribute('href', expectedHref);
    });
  }

  test('the review link opens its page', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto('/app');
    await nextStep(page).getByRole('link', { name: 'Review your brief' }).click();
    await expect(page).toHaveURL(`/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=brief`);
  });
});

test.describe('edge cases', () => {
  test('while staff prepare the brief: a waiting card, no primary link, and Go to chat', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await page.goto('/app');
    await expect(
      nextStep(page).getByRole('heading', { name: 'The Alias team is preparing your brief' }),
    ).toBeVisible();
    await expect(nextStep(page).getByRole('link')).toHaveText(['Go to chat']);
    await expect(currentStep(page)).toContainText('Brief');
  });

  test('Meta connected, not published yet: "publishing" and no link', async ({ page }) => {
    await seedCheckpoint(page, 'meta_connected', { persona: 'farzana' });
    await page.goto('/app');
    await expect(
      nextStep(page).getByRole('heading', { name: 'The Alias team is publishing your campaign' }),
    ).toBeVisible();
    await expect(nextStep(page).getByRole('link')).toHaveCount(0);
    await expect(currentStep(page)).toContainText('Live');
  });

  test('Kanchan Catering (a conversation, no run yet): Go to chat', async ({ page }) => {
    await seedCheckpoint(page, 'start', {
      persona: 'farzana',
      organisationId: ORGANISATIONS.kanchanCatering,
    });
    await page.goto('/app');
    await expect(nextStep(page).getByRole('link')).toHaveText(['Go to chat']);
    await expect(currentStep(page)).toContainText('Chat');
  });

  test('Kanchan Bake House at start (no conversation yet): prompts to start a conversation', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start', { persona: 'farzana' });
    await page.goto('/app');
    await expect(
      nextStep(page).getByRole('heading', { name: "Let's plan your first campaign" }),
    ).toBeVisible();
    const links = nextStep(page).getByRole('link');
    await expect(links).toHaveText(['Start conversation']);
    await expect(links).toHaveAttribute('href', '/app/chat');
  });

  test('at 375px nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'creatives_approved', { persona: 'farzana' });
    await page.goto('/app');
    await expect(nextStep(page).getByRole('link', { name: 'Connect Meta' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
      await page.goto('/app');
      await expect(nextStep(page).getByRole('link', { name: 'Review your brief' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('a session for a workspace Farzana may not see falls back to her own', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_client_review');
    await page.addInitScript(
      ({ key, organisationId }) => {
        window.sessionStorage.setItem(
          key,
          JSON.stringify({ personaId: 'persona-farzana', selectedOrganisationId: organisationId }),
        );
      },
      { key: SESSION_STORAGE_KEY, organisationId: ORGANISATIONS.shaplaWeaves },
    );
    // The guard reads the real session; the demo session above only picks the workspace.
    await signInViaApi(page, 'farzana');
    await page.goto('/app');
    await expect(pageHeading(page, 'Home')).toBeVisible();
    await expect(nextStep(page).getByRole('link', { name: 'Review your brief' })).toBeVisible();
  });
});
