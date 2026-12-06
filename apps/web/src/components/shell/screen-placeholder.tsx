import { Construction } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/empty-state';
import type messages from '../../../messages/en.json';

/**
 * The skeleton issue that builds each screen still to come (docs/screen-map.md, "Skeleton issues
 * A–D"; B is split into B1, #11, which built `/`, `/chat`, `/app` and `/app/chat`, and B2, #12;
 * C, #13, built the admin dashboard, inbox, brief review, planner, clients and staff).
 * Until then the route shows only its title and this note.
 */
const BUILT_IN = {
  appBrief: 'B2',
  appPlan: 'B2',
  appCreatives: 'B2',
  appCampaigns: 'B2',
  appCampaign: 'B2',
  appHistory: 'B2',
  appSettings: 'B2',
  adminStudio: 'D',
  adminPublishing: 'D',
  adminCampaign: 'D',
} as const;

export type ScreenKey = keyof typeof BUILT_IN;

/** Every screen with a title in `screens.titles`, built or not. */
export type ScreenTitleKey = keyof (typeof messages)['screens']['titles'];

/** The browser-tab title of a screen, for its page's `generateMetadata`. */
export async function screenMetadata(screen: ScreenTitleKey): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t(`titles.${screen}`) }) };
}

/** A not-yet-built screen: its title and "This screen is built in skeleton X". */
export async function ScreenPlaceholder({ screen }: { screen: ScreenKey }) {
  const t = await getTranslations('screens');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t(`titles.${screen}`)}</h1>
      <EmptyState
        icon={Construction}
        title={t('notBuiltTitle')}
        description={t('builtIn', { skeleton: BUILT_IN[screen] })}
      />
    </div>
  );
}
