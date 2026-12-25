import { getFormatter, getTranslations } from 'next-intl/server';
import { CreativePreview, type CreativePreviewData } from '@/components/creative-preview';
import { MetricTile } from '@/components/metric-tile';
import { Money } from '@/components/money';
import { DesignSection } from './design-section';

/** A rate with two decimals (2.04%), as the campaign screens show CTR. */
const PERCENT = { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/**
 * CreativePreview in both frames (Feed 1:1, Story 9:16) and MetricTile with a count, a
 * percentage, money and "not yet". The sample creatives use the demo's own SVGs; their copy comes
 * from `design.campaignParts` (the style guide can't read demo data).
 */
export async function CampaignPartsSection() {
  const t = await getTranslations('design.campaignParts');
  const format = await getFormatter();
  const samples: (CreativePreviewData & { id: string })[] = [
    {
      id: 'design-feed',
      placement: 'feed',
      imageSrc: '/demo/kanchan-custom-cake-feed.svg',
      imageAlt: t('feed.imageAlt'),
      primaryText: t('feed.primaryText'),
      headline: t('feed.headline'),
      callToAction: 'send_message',
    },
    {
      id: 'design-story',
      placement: 'story',
      imageSrc: '/demo/kanchan-cookie-box-story.svg',
      imageAlt: t('story.imageAlt'),
      primaryText: t('story.primaryText'),
      headline: t('story.headline'),
      callToAction: 'order_now',
    },
  ];

  return (
    <DesignSection id="campaign-parts" title={t('title')} howToUse={t('howToUse')}>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {samples.map((creative) => (
          <CreativePreview key={creative.id} creative={creative} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile label={t('impressions')} value={format.number(182_400)} />
        <MetricTile label={t('ctr')} value={format.number(0.0204, PERCENT)} />
        <MetricTile label={t('spend')} value={<Money amount={2_845_000} />} />
        <MetricTile label={t('cpc')} value={t('notYet')} />
      </div>
    </DesignSection>
  );
}
