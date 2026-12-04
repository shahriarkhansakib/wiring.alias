import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DesignSection } from './design-section';

/** A Card with every part: header (title, description), content and footer. */
export async function CardSection() {
  const t = await getTranslations('design.cards');

  return (
    <DesignSection id="cards" title={t('title')} howToUse={t('howToUse')}>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>{t('cardTitle')}</CardTitle>
          <CardDescription>{t('cardDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <p>{t('cardContent')}</p>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="ghost">{t('secondaryAction')}</Button>
          <Button>{t('primaryAction')}</Button>
        </CardFooter>
      </Card>
    </DesignSection>
  );
}
