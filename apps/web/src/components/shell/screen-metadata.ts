import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type messages from '../../../messages/en.json';

/** Every screen with a title in `screens.titles`. */
export type ScreenTitleKey = keyof (typeof messages)['screens']['titles'];

/** The browser-tab title of a screen, for its page's `generateMetadata`. */
export async function screenMetadata(screen: ScreenTitleKey): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t(`titles.${screen}`) }) };
}
