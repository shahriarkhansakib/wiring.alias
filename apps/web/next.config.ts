import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// next-intl without i18n routing: the locale is fixed to `en` in src/i18n/request.ts (the
// plugin's default path), so there is no `[locale]` segment and no middleware.
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {};

export default withNextIntl(nextConfig);
