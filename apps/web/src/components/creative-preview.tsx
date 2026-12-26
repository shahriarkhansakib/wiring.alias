import type { CallToAction, CreativePlacement, CreativeTextAlign } from '@alias/contracts';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** What one ad shows. */
export type CreativePreviewData = {
  placement: CreativePlacement;
  imageSrc: string;
  /** What the image shows, for screen readers. */
  imageAlt: string;
  /** The text above the image. */
  primaryText: string;
  headline: string;
  callToAction: CallToAction;
  /** Defaults to left. */
  textAlign?: CreativeTextAlign;
  /** Shows a bottom gradient over the image. */
  scrim?: boolean;
};

/** The frame of each placement: a square Feed post or a tall 9:16 Story. */
const FRAME = {
  feed: 'aspect-square',
  story: 'aspect-9/16',
} as const satisfies Record<CreativePlacement, string>;

const TEXT_ALIGN = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const satisfies Record<CreativeTextAlign, string>;

/**
 * One ad as it will appear on Meta: the primary text, the image in its Feed (1:1) or Story (9:16)
 * frame, the headline, and the call to action. The call to action is a plain label, not a button:
 * this is a preview, and nothing on it can be clicked. Labels come from `creativePreview` in
 * messages/en.json; the copy comes from `creative`.
 */
export function CreativePreview({
  creative,
  pageName,
  className,
}: {
  creative: CreativePreviewData;
  /** Optional Facebook Page / business name for a realistic Sponsored ad header. */
  pageName?: string;
  className?: string;
}) {
  const t = useTranslations('creativePreview');
  const textAlign = creative.textAlign ?? 'left';

  return (
    <Card
      className={cn('gap-3 pt-0', className)}
      data-placement={creative.placement}
      data-text-align={textAlign}
      data-scrim={creative.scrim ? 'true' : 'false'}
      aria-label={t('label', { placement: creative.placement, headline: creative.headline })}
      role="group"
    >
      {pageName ? (
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 pt-3 pb-2.5 text-xs">
          <span className="truncate font-medium text-card-foreground">{pageName}</span>
          <span className="shrink-0 text-muted-foreground">{t('sponsored')}</span>
        </div>
      ) : null}
      <div className={cn('relative w-full overflow-hidden bg-muted', FRAME[creative.placement])}>
        {/* Local SVG illustrations (Q4): nothing to optimise, so Next serves them as they are. */}
        <Image
          src={creative.imageSrc}
          alt={creative.imageAlt}
          fill
          unoptimized
          className="object-cover"
        />
        {creative.scrim ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background/80 via-background/30 to-transparent"
          />
        ) : null}
      </div>
      <CardContent className={cn('flex flex-col gap-2', TEXT_ALIGN[textAlign])}>
        <p className="text-xs font-medium text-muted-foreground">
          {t('placement', { placement: creative.placement })}
        </p>
        <p className="whitespace-pre-line">{creative.primaryText}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">{creative.headline}</p>
          <span className="rounded-md border px-2 py-1 text-xs font-medium">
            {t('callToAction', { action: creative.callToAction })}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
