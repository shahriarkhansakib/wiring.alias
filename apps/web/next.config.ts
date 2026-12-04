import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// next-intl without i18n routing: the locale is fixed to `en` in src/i18n/request.ts (the
// plugin's default path), so there is no `[locale]` segment and no middleware.
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  // `next dev` would otherwise write managed instruction blocks into apps/web/AGENTS.md (a pointer
  // to its bundled docs, and "follow upgrade reminders"). AGENTS.md is written by hand here, and
  // changes start from an issue, so both are off; apps/web/AGENTS.md has its own docs pointer.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default withNextIntl(nextConfig);
