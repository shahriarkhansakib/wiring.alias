import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// next-intl without i18n routing: the locale is fixed to `en` in src/i18n/request.ts (the
// plugin's default path), so there is no `[locale]` segment and no middleware.
const withNextIntl = createNextIntlPlugin();

/**
 * Sent with every page and API response. There is no `script-src`: Next.js and next-themes use
 * inline scripts, and nonces would make every page render on each request.
 */
const RESPONSE_HEADERS = [
  {
    key: 'Content-Security-Policy',
    value: "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  },
  { key: 'X-Frame-Options', value: 'DENY' }, // the same as `frame-ancestors`, for old browsers
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(), payment=()' },
  // Browsers ignore this one over plain http, so localhost is not affected.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: RESPONSE_HEADERS }],
  // `next dev` would otherwise write managed instruction blocks into apps/web/AGENTS.md (a pointer
  // to its bundled docs, and "follow upgrade reminders"). AGENTS.md is written by hand here, and
  // changes start from an issue, so both are off; apps/web/AGENTS.md has its own docs pointer.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default withNextIntl(nextConfig);
