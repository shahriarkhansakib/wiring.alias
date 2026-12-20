import { expect, type Page, test } from '@playwright/test';
import {
  DEMO_STORAGE_KEY,
  expectNoAxeViolations,
  horizontalOverflow,
  ORGANISATIONS,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
} from './support';

// Brief review inside `/app/campaigns?org=...&step=brief`: Approve, Request changes with a
// required comment (D6), the waiting state (Q1) with the earlier version readable, and v2.

const BRIEF_URL = `/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=brief`;
const CATERING_BRIEF_URL = `/app/campaigns?org=${ORGANISATIONS.kanchanCatering}&step=brief`;

const COMMENT = 'Add cookie boxes for Eid gifts';
const WAITING = 'The Alias team is preparing this';

const approveButton = (page: Page) => page.getByRole('button', { name: 'Approve', exact: true });
const requestButton = (page: Page) => page.getByRole('button', { name: 'Request changes' });
const dialog = (page: Page) => page.getByRole('dialog');
const commentField = (page: Page) =>
  dialog(page).getByRole('textbox', { name: 'What would you like changed?' });

async function requestChanges(page: Page, comment: string) {
  await requestButton(page).click();
  await commentField(page).fill(comment);
  await dialog(page).getByRole('button', { name: 'Send request' }).click();
}

test.describe('happy paths', () => {
  test('Approve: confirm, toast, Home moves on, and the brief is approved', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto(BRIEF_URL);
    await expect(pageHeading(page, 'Kanchan Bake House')).toBeVisible();
    await expect(page.getByText('Client review', { exact: true })).toBeVisible();
    await expect(page.getByText('Version 1', { exact: true })).toBeVisible();

    await approveButton(page).click();
    await dialog(page).getByRole('button', { name: 'Approve brief' }).click();
    await expect(page.getByText('Brief approved. Alias is planning your budget.')).toBeVisible();
    await expect(page).toHaveURL('/app');
    await expect(pageHeading(page, 'Home')).toBeVisible();

    await page.goto(BRIEF_URL);
    await expect(page.getByText('Approved', { exact: true })).toBeVisible();
    await expect(approveButton(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'See your next step' })).toBeVisible();
  });

  test('Request changes, then staff approve v2: the client sees v2 in client review', async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto(BRIEF_URL);
    await requestChanges(page, COMMENT);
    await expect(
      page.getByText('Your request was sent. Alias is updating your brief.'),
    ).toBeVisible();

    // The waiting state, with v1 readable below it: changes requested, and the comment.
    await expect(page.getByText(WAITING)).toBeVisible();
    await expect(approveButton(page)).toHaveCount(0);
    const v1 = page.getByRole('region', { name: 'Version 1' });
    await expect(v1.getByText('Changes requested')).toBeVisible();
    await expect(v1.getByText(COMMENT)).toBeVisible();

    // Tanvir approves Bake House v2 in a staff tab; the client's tab updates without a reload.
    const v2Id = await page.evaluate(
      ({ key, orgId }) => {
        const saved = JSON.parse(window.localStorage.getItem(key) ?? '{}') as {
          runs?: Array<{ id: string; organisationId: string }>;
          briefs?: Array<{ id: string; runId: string; version: number }>;
        };
        const run = saved.runs?.find((r) => r.organisationId === orgId);
        return saved.briefs?.find((b) => b.runId === run?.id && b.version === 2)?.id ?? '';
      },
      { key: DEMO_STORAGE_KEY, orgId: ORGANISATIONS.kanchanBakeHouse },
    );
    expect(v2Id).not.toBe('');
    const staff = await context.newPage();
    await prepareDemo(staff, 'tanvir');
    await staff.goto(`/admin/briefs/${v2Id}`);
    await expect(staff.getByText('Version 2 of 2')).toBeVisible();
    await staff.getByRole('button', { name: 'Send to client' }).click();
    await staff.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
    await expect(staff.getByText('Brief sent to the client.')).toBeVisible();

    await expect(page.getByText('Version 2 · Version 1: changes requested')).toBeVisible();
    await expect(page.getByText('Client review', { exact: true })).toBeVisible();
    await expect(approveButton(page)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Version 1' }).getByText(COMMENT)).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('while staff review v1: the waiting state, nothing to approve', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'farzana' });
    await page.goto(BRIEF_URL);
    await expect(page.getByText(WAITING)).toBeVisible();
    await expect(approveButton(page)).toHaveCount(0);
    await expect(requestButton(page)).toHaveCount(0);
  });

  test('Kanchan Catering (no run yet): an empty state that leads to the chat', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_client_review', {
      persona: 'farzana',
      organisationId: ORGANISATIONS.kanchanCatering,
    });
    await page.goto(CATERING_BRIEF_URL);
    await expect(page.getByText('Nothing here yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to chat' })).toHaveAttribute(
      'href',
      '/app/chat',
    );
    await expect(page.getByText('Kanchan Bake House')).toHaveCount(0);
  });

  test('cancelling Request changes changes nothing', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto(BRIEF_URL);
    await requestButton(page).click();
    await commentField(page).fill(COMMENT);
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(approveButton(page)).toBeVisible();
    await expect(page.getByText(WAITING)).toHaveCount(0);
  });

  test('a long Bangla and English comment is stored and shown as written', async ({ page }) => {
    const comment = `ঈদের জন্য কুকি বক্স যোগ করুন। ${'Add cookie boxes for Eid gifts. '.repeat(10)}`;
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto(BRIEF_URL);
    await requestChanges(page, comment);
    await expect(page.getByRole('region', { name: 'Version 1' })).toContainText(comment.trim());
  });

  test('at 375px nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
    await page.goto(BRIEF_URL);
    await expect(approveButton(page)).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme, also with the dialog open`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
      await page.goto(BRIEF_URL);
      await expect(approveButton(page)).toBeVisible();
      await expectNoAxeViolations(page);
      await requestButton(page).click();
      await dialog(page).getByRole('button', { name: 'Send request' }).click();
      await expect(dialog(page).getByText("Write what you'd like changed")).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  for (const [label, comment] of [
    ['empty', ''],
    ['only spaces', '   '],
  ] as const) {
    test(`an ${label} comment can't be sent: the field says it is required`, async ({ page }) => {
      await seedCheckpoint(page, 'brief_in_client_review', { persona: 'farzana' });
      await page.goto(BRIEF_URL);
      await requestChanges(page, comment);
      await expect(
        dialog(page).getByText("Write what you'd like changed before sending."),
      ).toBeVisible();
      await expect(commentField(page)).toHaveAttribute('aria-invalid', 'true');
      await expect(commentField(page)).toBeFocused();

      // Nothing was sent: closing the dialog shows v1 still waiting for the client.
      await dialog(page).getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByText('Client review', { exact: true })).toBeVisible();
      await expect(page.getByText(WAITING)).toHaveCount(0);
    });
  }
});
