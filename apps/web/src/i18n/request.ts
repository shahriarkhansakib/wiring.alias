import { getRequestConfig } from 'next-intl/server';
import messages from '../../messages/en.json';

/**
 * next-intl's per-request configuration. The prototype is English only (see the MVP in README.md),
 * so the locale is fixed and every string comes from messages/en.json.
 */
export default getRequestConfig(async () => ({
  locale: 'en',
  messages,
}));
