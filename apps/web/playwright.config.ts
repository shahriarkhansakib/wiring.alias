import { defineConfig, devices } from '@playwright/test';

// Port 3100, not 3000, so the smoke tests can run while `pnpm dev` is open.
const webPort = 3100;
const webOrigin = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  // Two workers on CI to shorten the step; one locally so a run stays easy to follow. Each spec
  // seeds its own demo state per tab (`e2e/support.ts`), so workers share nothing.
  workers: process.env.CI ? 2 : 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL: webOrigin,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // Run Next directly, not through `pnpm exec`: on Linux `pnpm exec` exits at once and leaves
    // next-server orphaned in another process group, so Playwright cannot stop it at teardown
    // and waits forever for its output pipes (the CI E2E hang). Needs `pnpm build` first;
    // `pnpm test:e2e` runs the build through Turborepo.
    command: `node node_modules/next/dist/bin/next start -p ${webPort}`,
    url: webOrigin,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
