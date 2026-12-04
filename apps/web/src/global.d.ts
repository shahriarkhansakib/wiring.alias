import type messages from '../messages/en.json';

// Types next-intl's message keys from en.json, so `t('a.mistyped.key')` fails `pnpm typecheck`.
declare module 'next-intl' {
  interface AppConfig {
    Locale: 'en';
    Messages: typeof messages;
  }
}
