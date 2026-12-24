import { createHmac } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { adminNav, E2E_ACCOUNTS, pageHeading, prepareDemo, WCAG_22_AA } from './support';

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.alias.local`;
}

function decodeBase32(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const normalized = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const char of normalized) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function generateTotpCode(secret: string): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(counterBuffer).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binaryCode =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binaryCode % 1_000_000).padStart(6, '0');
}

async function createInviteAsNusrat(page: Page): Promise<string> {
  await prepareDemo(page, 'nusrat');
  await page.goto('/admin/staff');
  await expect(page.getByRole('heading', { name: 'Staff invites' })).toBeVisible();
  await page.getByRole('button', { name: 'Create invite link' }).click();
  const linkInput = page.getByRole('textbox', { name: 'New invite link (shown once)' });
  await expect(linkInput).toBeVisible();
  const url = await linkInput.inputValue();
  expect(url).toMatch(/\/invite\/[A-Za-z0-9_-]+$/);
  return new URL(url).pathname;
}

test.describe('happy paths', () => {
  test('super admin creates an invite link; signed-out visitor signs up and accepts it to become staff', async ({
    page,
  }) => {
    const invitePath = await createInviteAsNusrat(page);

    // Signed-out visitor opens the invite link -> sent to /sign-in?next=...
    await prepareDemo(page);
    await page.goto(invitePath);
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(invitePath)}`));

    // Visitor creates a new account and is sent back to the invite link
    await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(page).toHaveURL(new RegExp(`/sign-up\\?next=${encodeURIComponent(invitePath)}`));

    const email = uniqueEmail('invited-staff');
    await page.getByRole('textbox', { name: 'Full name' }).fill('Mina Rahman');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill('StrongPass123!');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(invitePath);
    await expect(pageHeading(page, 'Staff invitation')).toBeVisible();
    await expect(page.getByText('Operator')).toBeVisible();

    await page.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(page).toHaveURL('/admin');
    await expect(adminNav(page)).toBeVisible();
  });

  test('revoking an invite link before and after someone opens it stops it from working', async ({
    page,
    browser,
  }) => {
    const invitePath = await createInviteAsNusrat(page);

    // Another signed-in user opens the invite link (sees Accept button)
    const staffContext = await browser.newContext();
    const staffPage = await staffContext.newPage();
    await prepareDemo(staffPage);
    await staffPage.goto('/sign-up');
    await staffPage.getByRole('textbox', { name: 'Full name' }).fill('Revoke Watcher');
    await staffPage.getByRole('textbox', { name: 'Email' }).fill(uniqueEmail('revoke-watcher'));
    await staffPage.getByRole('textbox', { name: 'Password' }).fill('StrongPass123!');
    await staffPage.getByRole('button', { name: 'Create account' }).click();
    await expect(staffPage).toHaveURL('/app');

    await staffPage.goto(invitePath);
    await expect(staffPage.getByRole('button', { name: 'Accept invitation' })).toBeVisible();

    // Super admin revokes the pending invite link
    await page.getByRole('button', { name: 'Revoke' }).first().click();
    await expect(page.getByText('Invite link revoked.')).toBeVisible();

    // When the viewer clicks Accept invitation, it is refused
    await staffPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(staffPage.getByText('Invitation unavailable')).toBeVisible();
    await expect(
      staffPage.getByText('This invite link is invalid, expired, or has already been used.'),
    ).toBeVisible();

    await staffContext.close();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds no WCAG 2.2 AA violations on /admin/staff and /invite/[token] in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      const invitePath = await createInviteAsNusrat(page);
      // Wait for the Sonner "Invite link created." toast entrance transition to reach full opacity
      // so axe does not measure mid-fade blended foreground contrast.
      await expect
        .poll(() =>
          page
            .locator('[data-sonner-toast]')
            .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '1')),
        )
        .toBe(true);
      const staffResults = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(staffResults.violations).toEqual([]);

      await prepareDemo(page, 'farzana');
      await page.goto(invitePath);
      await expect(page.getByRole('button', { name: 'Accept invitation' })).toBeVisible();
      const inviteResults = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(inviteResults.violations).toEqual([]);
    });
  }
});

test.describe('edge cases', () => {
  test('a used invite link stops working for a second person', async ({ page, browser }) => {
    const invitePath = await createInviteAsNusrat(page);

    const firstContext = await browser.newContext();
    const firstPage = await firstContext.newPage();
    await prepareDemo(firstPage);
    await firstPage.goto('/sign-up');
    await firstPage.getByRole('textbox', { name: 'Full name' }).fill('First User');
    await firstPage.getByRole('textbox', { name: 'Email' }).fill(uniqueEmail('first-accept'));
    await firstPage.getByRole('textbox', { name: 'Password' }).fill('StrongPass123!');
    await firstPage.getByRole('button', { name: 'Create account' }).click();
    await expect(firstPage).toHaveURL('/app');
    await firstPage.goto(invitePath);
    await firstPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(firstPage).toHaveURL('/admin');
    await firstContext.close();

    // Second user opens the already-used link -> refused
    await prepareDemo(page, 'farzana');
    await page.goto(invitePath);
    await expect(page.getByText('Invitation unavailable')).toBeVisible();
    await expect(
      page.getByText('This invite link is invalid, expired, or has already been used.'),
    ).toBeVisible();
  });

  test('platform staff must set up 2FA when mfaRequired is true before seeing admin features', async ({
    page,
  }) => {
    const invitePath = await createInviteAsNusrat(page);

    // Sign up a fresh user and accept the invite
    await prepareDemo(page);
    await page.goto('/sign-up');
    const password = 'StrongPass123!';
    await page.getByRole('textbox', { name: 'Full name' }).fill('MFA Staff');
    await page.getByRole('textbox', { name: 'Email' }).fill(uniqueEmail('mfa-staff'));
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/app');

    // Enforce mfaRequired in this browser tab only so parallel workers are unaffected
    await page.route('**/api/v1/access-context', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        principalType: string;
        requirePlatformMfa: boolean;
        mfaRequired: boolean;
        user: { mfaEnabled: boolean };
      };
      if (body.principalType === 'admin' && !body.user.mfaEnabled) {
        body.requirePlatformMfa = true;
        body.mfaRequired = true;
      }
      await route.fulfill({ response, json: body });
    });

    await page.goto(invitePath);
    await page.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(page).toHaveURL('/admin');

    // 2FA setup gate blocks admin nav until TOTP is verified
    await expect(page.getByText('Set up two-factor authentication')).toBeVisible();
    await expect(adminNav(page)).toHaveCount(0);

    await page.getByLabel('Confirm your password').fill(password);
    await page.getByRole('button', { name: 'Continue' }).click();

    const secretCode = await page.locator('code').textContent();
    expect(secretCode).toBeTruthy();
    const totp = generateTotpCode(secretCode ?? '');

    await page.getByLabel('Verification code').fill(totp);
    await page.getByRole('button', { name: 'Verify and continue' }).click();

    await expect(adminNav(page)).toBeVisible();
  });
});

test.describe('error cases', () => {
  test('a non-super-admin (operator) cannot see /admin/staff or create invites', async ({
    page,
  }) => {
    await prepareDemo(page, 'tanvir');
    await page.goto('/admin/staff');
    await expect(page.getByText('This page is for admins')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create invite link' })).toHaveCount(0);
  });

  test('a guessed or altered invite token shows a generic invalid link message', async ({
    page,
  }) => {
    await prepareDemo(page, 'farzana');
    await page.goto('/invite/completely-guessed-token-12345');
    await expect(page.getByText('Invitation unavailable')).toBeVisible();
    await expect(
      page.getByText('This invite link is invalid, expired, or has already been used.'),
    ).toBeVisible();
    expect(E2E_ACCOUNTS.farzana.email).toBeTruthy();
  });
});
