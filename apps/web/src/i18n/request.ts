import { getRequestConfig } from 'next-intl/server';
import messages from '../../messages/en.json';

/**
 * next-intl's per-request configuration. The prototype is English only (see the MVP in README.md),
 * so the locale is fixed and every string comes from messages/en.json.
 *
 * `timeZone` is fixed to Bangladesh time, so a chat time formatted on the server (in UTC on most
 * hosts) and in the browser (in the visitor's zone) is the same text and hydration never
 * mismatches. `NextIntlClientProvider` in the root layout passes it on to client components.
 * `now` is not set: it only matters for relative times ("5 minutes ago"), which nothing shows yet.
 */
export default getRequestConfig(async () => ({
  locale: 'en',
  timeZone: 'Asia/Dhaka',
  messages,
}));
