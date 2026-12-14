import type { BdtAmount } from '@alias/contracts';
import { Gift } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('landing');
  return { title: t('metaTitle') };
}

/** "How it works", in the journey's order (docs/screen-map.md, `/`). */
const STEPS = ['chat', 'brief', 'plan', 'creatives', 'publish', 'results'] as const;

/**
 * The pricing tiers (D11): placeholders, never enforced or sold. The monthly management fee is in
 * poisha (1 BDT = 100 poisha), like every amount.
 */
const TIERS: { key: 'starter' | 'growth' | 'scale'; monthlyFee: BdtAmount }[] = [
  { key: 'starter', monthlyFee: 15_000_00 },
  { key: 'growth', monthlyFee: 30_000_00 },
  { key: 'scale', monthlyFee: 60_000_00 },
];

const TIER_POINTS = ['point1', 'point2', 'point3'] as const;

/**
 * The landing page: the hero with **Start a free chat** (the one primary action), How it works and
 * pricing. Static: it reads no demo data. No testimonials or reviews, ever (the map).
 */
export default async function LandingPage() {
  const t = await getTranslations('landing');

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-12 sm:py-16">
      <section aria-labelledby="hero-title" className="flex flex-col items-start gap-5">
        <p className="text-sm font-medium text-muted-foreground">{t('hero.eyebrow')}</p>
        <h1
          id="hero-title"
          className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
        >
          {t('hero.title')}
        </h1>
        <p className="max-w-prose text-muted-foreground">{t('hero.description')}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Link href="/chat" className={buttonVariants({ size: 'lg' })}>
            {t('hero.cta')}
          </Link>
          <p className="text-sm text-muted-foreground">
            {t('hero.signInPrompt')}{' '}
            <Link
              href="/sign-in"
              className="font-medium text-foreground underline underline-offset-4"
            >
              {t('hero.signIn')}
            </Link>
          </p>
        </div>
      </section>

      <Separator />

      <section aria-labelledby="how-it-works-title" className="flex flex-col gap-6">
        <h2 id="how-it-works-title" className="text-2xl font-semibold tracking-tight">
          {t('howItWorks.title')}
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3 rounded-xl border p-4">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium tabular-nums"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="font-medium">{t(`howItWorks.steps.${step}.title`)}</h3>
                <p className="text-sm text-muted-foreground">
                  {t(`howItWorks.steps.${step}.description`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <Separator />

      <section aria-labelledby="pricing-title" className="flex flex-col gap-6">
        <h2 id="pricing-title" className="text-2xl font-semibold tracking-tight">
          {t('pricing.title')}
        </h2>
        <div className="flex gap-3 rounded-xl border bg-muted p-4">
          <Gift aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="flex flex-col gap-1">
            <p className="font-medium">{t('pricing.bannerTitle')}</p>
            <p className="text-sm text-muted-foreground">{t('pricing.bannerDescription')}</p>
          </div>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {TIERS.map(({ key, monthlyFee }) => (
            <li key={key}>
              <Card className="h-full">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>
                      <h3>{t(`pricing.tiers.${key}.name`)}</h3>
                    </CardTitle>
                    <Badge>{t('pricing.placeholder')}</Badge>
                  </div>
                  <CardDescription>
                    <Money amount={monthlyFee} className="text-2xl font-semibold text-foreground" />{' '}
                    {t('pricing.perMonth')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                    {TIER_POINTS.map((point) => (
                      <li key={point}>{t(`pricing.tiers.${key}.${point}`)}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
