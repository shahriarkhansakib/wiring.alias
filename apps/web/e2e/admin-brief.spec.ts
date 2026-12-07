import type { DemoState } from '@alias/contracts';
import { expect, type Page, test } from '@playwright/test';
import { applyRequestBriefChanges } from '@/lib/data/briefs';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import { applySignIn, applySignOut } from '@/lib/data/session';
import {
  expectNoAxeViolations,
  ORGANISATIONS,
  pageHeading,
  prepareDemo,
  seedCheckpoint,
  seedDemo,
} from './support';

// Brief review (`/admin/briefs/[id]`, skeleton C): Approve → send to client, for v1 and for v2
// after the client's change request (D6); older versions read-only.

const COMMENT = 'Add cookie boxes for Eid gifts';

/** The story brief's versions, oldest first. */
function storyBriefs(state: DemoState) {
  const run = state.runs.find((r) => r.organisationId === ORGANISATIONS.kanchanBakeHouse);
  return state.briefs.filter((b) => b.runId === run?.id).sort((a, b) => a.version - b.version);
}

/** `brief_in_client_review` plus Farzana's change request: v2 waits for staff. */
function withChangeRequest(): DemoState {
  const checkpoint = buildCheckpoint('brief_in_client_review');
  const run = checkpoint.runs.find((r) => r.organisationId === ORGANISATIONS.kanchanBakeHouse);
  const asFarzana = applySignIn(checkpoint, { email: 'farzana@kanchanbakehouse.example' });
  return applySignOut(
    applyRequestBriefChanges(asFarzana, { runId: run?.id ?? '', comment: COMMENT }),
  );
}

async function approve(page: Page) {
  await page.getByRole('button', { name: 'Approve → send to client' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve and send' }).click();
  await expect(page.getByText('Brief sent to the client.')).toBeVisible();
}

test.describe('happy paths', () => {
  test("from brief_in_staff_review: Tanvir approves v1, and Farzana's Home asks her to review it", async ({
    page,
    context,
  }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    // Reached from the dashboard (D4: no briefs list).
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Review the next brief' }).click();
    await expect(pageHeading(page, 'Brief review')).toBeVisible();
    await expect(page.getByText('Version 1 of 1')).toBeVisible();
    await expect(page.getByText('Staff review')).toBeVisible();

    await approve(page);
    await expect(page.getByText('Client review')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve → send to client' })).toHaveCount(0);
    await expect(page.getByText("Waiting for the client's decision.")).toBeVisible();

    const farzana = await context.newPage();
    await prepareDemo(farzana, 'farzana');
    await farzana.goto('/app');
    await expect(farzana.getByRole('link', { name: 'Review your brief' })).toBeVisible();
  });

  test("after the client's change request, v2 shows her comment and can be approved", async ({
    page,
  }) => {
    const state = withChangeRequest();
    const [, v2] = storyBriefs(state);
    await seedDemo(page, state, 'tanvir');
    await page.goto(`/admin/briefs/${v2?.id}`);
    await expect(page.getByText('Version 2 of 2')).toBeVisible();
    await expect(page.getByText('The client asked for changes to version 1')).toBeVisible();
    await expect(page.getByText(COMMENT)).toBeVisible();
    await approve(page);
    await expect(page.getByText('Client review')).toBeVisible();
  });
});

test.describe('edge cases', () => {
  test('v1 after a change request is read-only and links to the current version', async ({
    page,
  }) => {
    const state = withChangeRequest();
    const [v1] = storyBriefs(state);
    await seedDemo(page, state, 'nusrat');
    await page.goto(`/admin/briefs/${v1?.id}`);
    await expect(page.getByText('Changes requested')).toBeVisible();
    await expect(page.getByText('The current one is version 2')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve → send to client' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Open the current version' }).click();
    await expect(page.getByText('Version 2 of 2')).toBeVisible();
  });

  test('cancelling the dialog changes nothing', async ({ page }) => {
    await seedCheckpoint(page, 'brief_in_staff_review', { persona: 'tanvir' });
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Review the next brief' }).click();
    await page.getByRole('button', { name: 'Approve → send to client' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Staff review')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const state = withChangeRequest();
      const [, v2] = storyBriefs(state);
      await seedDemo(page, state, 'tanvir');
      await page.goto(`/admin/briefs/${v2?.id}`);
      await expect(page.getByText(COMMENT)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('error cases', () => {
  test("as Tanvir, Shapla Weaves' brief shows the no-access state, with no Approve", async ({
    page,
  }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/briefs/brief-shapla-1-v1');
    await expect(page.getByText("You don't have access to this client")).toBeVisible();
    await expect(page.getByRole('button', { name: /Approve/ })).toHaveCount(0);
  });

  test('an unknown brief id shows "Page not found"', async ({ page }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/briefs/no-such-brief');
    await expect(page.getByText('Page not found').first()).toBeVisible();
  });
});
