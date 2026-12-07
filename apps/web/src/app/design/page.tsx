import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { BadgeSection } from './_components/badge-section';
import { ButtonSection } from './_components/button-section';
import { CampaignPartsSection } from './_components/campaign-parts-section';
import { CardSection } from './_components/card-section';
import { ChatComposerSection } from './_components/chat-composer-section';
import { ChatSection } from './_components/chat-section';
import { ColourSection } from './_components/colour-section';
import { DataDisplaySection } from './_components/data-display-section';
import { FormControlsSection } from './_components/form-controls-section';
import { InputSection } from './_components/input-section';
import { MoneySection } from './_components/money-section';
import { NavigationSection } from './_components/navigation-section';
import { OverlaysSection } from './_components/overlays-section';
import { ShapeSection } from './_components/shape-section';
import { StatesSection } from './_components/states-section';
import { StatusSection } from './_components/status-section';
import { TypeSection } from './_components/type-section';

/** Internal style guide for the team: linked from the header, not indexed. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('design');
  return {
    title: t('metaTitle'),
    robots: { index: false, follow: false },
  };
}

export default async function DesignPage() {
  const t = await getTranslations('design');

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-12 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-prose text-muted-foreground">{t('intro')}</p>
      </div>
      <ColourSection />
      <TypeSection />
      <ShapeSection />
      <ButtonSection />
      <InputSection />
      <CardSection />
      <BadgeSection />
      <FormControlsSection />
      <NavigationSection />
      <OverlaysSection />
      <DataDisplaySection />
      <ChatSection />
      <ChatComposerSection />
      <StatusSection />
      <MoneySection />
      <CampaignPartsSection />
      <StatesSection />
    </main>
  );
}
