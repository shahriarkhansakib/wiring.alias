import { expect, type Page, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectNoAxeViolations,
  horizontalOverflow,
  pageHeading,
  prepareDemo,
} from './support';

const log = (page: Page) => page.getByRole('log', { name: 'Conversation with Alias' });
const aiMessages = (page: Page) => log(page).locator('[data-author="ai"]');
const quickReply = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Suggested answers' }).getByRole('button', { name });
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message Alias' });
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Your email' });
const continueButton = (page: Page) => page.getByRole('button', { name: 'Continue' });

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function answer(page: Page, replies: string[]) {
  for (const reply of replies) {
    await expect(quickReply(page, reply)).toBeVisible();
    const asked = await aiMessages(page).count();
    await quickReply(page, reply).click();
    await expect(aiMessages(page)).toHaveCount(asked + 1);
  }
}

test.describe('happy paths', () => {
  test('a visitor answers scripted intake in browser state and persists transcript after sign-up and workspace creation', async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const email = `intake-${suffix}@e2e.alias.local`;
    const workspaceName = `Dhaka Cakes ${suffix}`;

    await page.goto('/chat');
    await expect(pageHeading(page, 'Chat with Alias')).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(1);

    await answer(page, [
      'Custom cakes',
      'More orders through Facebook and Instagram messages',
      'Dhanmondi, Mohammadpur and Lalmatia',
      '৳30,000 for 14 days',
    ]);

    await expect(aiMessages(page).last()).toContainText('What email should I use');
    await expect(emailField(page)).toBeVisible();
    await expect(emailField(page)).toHaveAccessibleDescription(/never share it/);
    // Continue starts disabled until a valid email is entered.
    await expect(continueButton(page)).toBeDisabled();
    await expect(composer(page)).toHaveCount(0);

    await emailField(page).fill(email);
    await expect(continueButton(page)).toBeEnabled();
    await continueButton(page).click();

    // Moves to real sign-up with email prefilled and redirects to /app after sign-up.
    await expect(page).toHaveURL(/\/sign-up\?/);
    await expect(page.getByLabel('Email')).toHaveValue(email);
    await page.getByLabel('Full name').fill(`Intake Owner ${suffix}`);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL('/app');
    await expect(page.getByRole('heading', { name: 'Create your first workspace' })).toBeVisible();

    await page.getByLabel('Workspace name').fill(workspaceName);
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await expect(page.getByText(`Active workspace: ${workspaceName}`)).toBeVisible();

    // Verify intake transcript persisted into real API conversation and survived reload.
    await page.goto('/app/chat');
    await expect(pageHeading(page, 'Inbox')).toBeVisible();
    await expect(log(page)).toContainText('Custom cakes');
    await expect(log(page)).toContainText('৳30,000 for 14 days');
    await page.reload();
    await expect(log(page)).toContainText('Custom cakes');
    await expect(log(page)).toContainText('Dhanmondi, Mohammadpur and Lalmatia');

    // Verify initial brief-stage campaign was created without duplicating on reload.
    await page.goto('/app/campaigns');
    await expect(
      page.getByRole('link', { name: `${workspaceName} (Custom cakes)`, exact: true }),
    ).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('free text advances the script and reload preserves in-progress answers', async ({
    page,
  }) => {
    await page.goto('/chat');
    await composer(page).fill('Birthday cakes and cupcakes');
    await composer(page).press('Enter');
    await expect(log(page).getByText('Birthday cakes and cupcakes')).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(2);
    await expect(aiMessages(page).last()).toContainText('What would you like your ads to bring');

    await page.reload();
    await expect(log(page).getByText('Birthday cakes and cupcakes')).toBeVisible();
    await expect(aiMessages(page)).toHaveCount(2);
  });

  test('a quick reply moves keyboard focus to the message field; the email step takes it next', async ({
    page,
  }) => {
    await page.goto('/chat');
    await answer(page, ['Custom cakes', 'More orders through Facebook and Instagram messages']);

    await quickReply(page, 'All of Dhaka').focus();
    await page.keyboard.press('Enter');
    await expect(composer(page)).toBeFocused();

    await quickReply(page, '৳15,000 for 7 days').click();
    await expect(emailField(page)).toBeFocused();
  });

  test('a signed-in staff user opening /chat goes to /admin, and a signed-in client goes to /app/chat', async ({
    page,
    context,
  }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/chat');
    await expect(page).toHaveURL('/admin');

    const clientPage = await context.newPage();
    await prepareDemo(clientPage, 'farzana');
    await clientPage.goto('/chat');
    await expect(clientPage).toHaveURL('/app/chat');
    await expect(pageHeading(clientPage, 'Inbox')).toBeVisible();
  });

  test('at 375px nothing scrolls sideways, even with long quick replies', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/chat');
    await quickReply(page, 'Custom cakes').click();
    await expect(
      quickReply(page, 'More orders through Facebook and Instagram messages'),
    ).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme, asking and at the email step`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/chat');
      await expect(quickReply(page, 'Custom cakes')).toBeVisible();
      await expectNoAxeViolations(page);
      await answer(page, [
        'Custom cakes',
        'More orders through Facebook and Instagram messages',
        'All of Dhaka',
        '৳15,000 for 7 days',
      ]);
      await expect(emailField(page)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test('blank messages disable Send and cannot be submitted', async ({ page }) => {
    await page.goto('/chat');
    await expect(aiMessages(page)).toHaveCount(1);
    await composer(page).fill('   ');
    await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
    await composer(page).press('Enter');
    await expect(aiMessages(page)).toHaveCount(1);
  });

  for (const [name, email] of [
    ['an empty email', ''],
    ['a malformed email', 'not-an-email'],
  ] as const) {
    test(`${name} keeps Continue disabled and keeps the visitor signed out on /chat`, async ({
      page,
    }) => {
      await page.goto('/chat');
      await answer(page, [
        'Custom cakes',
        'More orders through Facebook and Instagram messages',
        'All of Dhaka',
        '৳15,000 for 7 days',
      ]);
      await emailField(page).fill(email);
      await expect(continueButton(page)).toBeDisabled();
      await expect(page).toHaveURL('/chat');
      await expect(emailField(page)).toBeVisible();
    });
  }
});
