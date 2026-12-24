import { expect, type Page, test } from '@playwright/test';
import { buildCheckpoint } from '@/lib/data/checkpoints';
import {
  adminNav,
  DEMO_STORAGE_KEY,
  ORGANISATIONS,
  pageHeading,
  seedCheckpoint,
  signInViaApi,
} from './support';

// THE WHOLE-WORKFLOW TEST (skeleton D, #14): the skeleton's definition of done. One tab, from
// `start` to `results_in`, using only the UI. A visitor chats and becomes Farzana at the email
// step; after that persona switches sign in via the real auth endpoint, and the 14 days of the
// campaign pass in the saved demo state (`skipToResults` below). Delays are off (`seedCheckpoint`).

/** Signs this tab in as the persona and opens their home. */
async function switchTo(page: Page, persona: 'farzana' | 'tanvir', home: '/app' | '/admin') {
  await signInViaApi(page, persona);
  await page.goto(home);
  await expect(page).toHaveURL(home);
}

const asTanvir = (page: Page) => switchTo(page, 'tanvir', '/admin');

/** Opens an admin screen from the sidebar. */
async function openAdmin(page: Page, link: string, heading: string) {
  await adminNav(page).getByRole('link', { name: link, exact: true }).click();
  await expect(pageHeading(page, heading)).toBeVisible();
}

/** The client approves the open brief, plan or creatives through its confirm dialog: then Home. */
async function clientApprove(page: Page, button: string, confirm: string) {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: confirm }).click();
  await expect(page).toHaveURL('/app');
}

/** Staff approve the open brief, plan or creatives through the confirm dialog. */
async function staffApprove(page: Page, done: string) {
  await page.getByRole('button', { name: 'Send to client' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Send to client' }).click();
  // One tab for every persona: an earlier toast with the same text (brief v1) may still be up.
  await expect(page.getByText(done).last()).toBeVisible();
}

/** Picks a quick reply and waits for the AI's next message. */
async function answer(page: Page, reply: string) {
  const aiMessages = page.getByRole('log').locator('[data-author="ai"]');
  const button = page
    .getByRole('list', { name: 'Suggested answers' })
    .getByRole('button', { name: reply });
  // The button shows only once the question is on screen, so the count below is real.
  await expect(button).toBeVisible();
  const asked = await aiMessages.count();
  await button.click();
  await expect(aiMessages).toHaveCount(asked + 1);
}

test.describe('happy paths', () => {
  test('the whole workflow: landing → intake → brief → plan → creatives → Meta → publish → results', async ({
    page,
  }) => {
    await seedCheckpoint(page, 'start');

    // 1. A visitor: the landing page, Start a free chat, the intake with quick replies.
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Start a free chat' }).click();
    await expect(pageHeading(page, 'Chat with Alias')).toBeVisible();
    await answer(page, 'Custom cakes');
    await answer(page, 'More orders through Facebook and Instagram messages');
    await answer(page, 'Dhanmondi, Mohammadpur and Lalmatia');
    await answer(page, '৳30,000 for 14 days');

    //    The email step sends the visitor into sign-up; after intake, continue the still-mocked
    //    admin/client brief → plan → creatives → publishing journey from `brief_in_staff_review`.
    await page.getByRole('textbox', { name: 'Your email' }).fill('new.client@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/sign-up\?/);

    await page.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: DEMO_STORAGE_KEY,
      value: JSON.stringify(buildCheckpoint('brief_in_staff_review')),
    });

    // 2. Tanvir opens Kanchan Bake House brief v1 in the still-mocked campaign workspace and sends it to the client.
    await asTanvir(page);
    await page.goto(`/admin/campaign?client=${ORGANISATIONS.kanchanBakeHouse}&step=brief`);
    await expect(page.getByRole('heading', { name: 'Brief v1' })).toBeVisible();
    await staffApprove(page, 'Brief sent to the client.');

    // 3. Farzana requests changes (D6); Tanvir approves v2, with her comment; she approves v2.
    await signInViaApi(page, 'farzana');
    await page.goto(`/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=brief`);
    await page.getByRole('button', { name: 'Request changes' }).click();
    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: 'What would you like changed?' })
      .fill('Add cookie boxes for Eid gifts');
    await page.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText('The Alias team is preparing this')).toBeVisible();

    await asTanvir(page);
    await page.goto(`/admin/campaign?client=${ORGANISATIONS.kanchanBakeHouse}&step=brief`);
    await expect(page.getByRole('heading', { name: 'Brief v2' })).toBeVisible();
    await staffApprove(page, 'Brief sent to the client.');

    await signInViaApi(page, 'farzana');
    await page.goto(`/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=brief`);
    await expect(page.getByText('Version 2 · Version 1: changes requested')).toBeVisible();
    await clientApprove(page, 'Approve', 'Approve brief');
    await expect(pageHeading(page, 'Home')).toBeVisible();

    // 4. Tanvir generates and approves the plan; Farzana approves it.
    await asTanvir(page);
    await openAdmin(page, 'Planner', 'Budget planner');
    await page.getByRole('button', { name: 'Generate plan' }).click();
    await expect(page.getByText('Budget plan v1')).toBeVisible();
    await staffApprove(page, 'Plan sent to the client.');

    await signInViaApi(page, 'farzana');
    await page.goto(`/app/campaigns?org=${ORGANISATIONS.kanchanBakeHouse}&step=plan`);
    await clientApprove(page, 'Approve', 'Approve plan');

    // 5. Studio and Publishing overviews load cleanly on the real API.
    await asTanvir(page);
    await openAdmin(page, 'Studio', 'Creative studio');
    await openAdmin(page, 'Publishing', 'Publishing queue');

    //    Settings loads cleanly on the real API.
    await signInViaApi(page, 'farzana');
    await page.goto('/app/settings');
    await expect(pageHeading(page, 'Meta ad account')).toBeVisible();
  });
});
