import { getTranslations } from 'next-intl/server';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DesignSection } from './design-section';

/** Label + Input in the default, filled, disabled and invalid states. */
export async function InputSection() {
  const t = await getTranslations('design.inputs');

  return (
    <DesignSection id="inputs" title={t('title')} howToUse={t('howToUse')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="design-input-default">{t('defaultLabel')}</Label>
          <Input id="design-input-default" type="email" placeholder={t('placeholder')} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="design-input-filled">{t('filledLabel')}</Label>
          <Input id="design-input-filled" defaultValue={t('filledValue')} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="design-input-disabled">{t('disabledLabel')}</Label>
          <Input id="design-input-disabled" defaultValue={t('filledValue')} disabled />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="design-input-invalid">{t('invalidLabel')}</Label>
          <Input
            id="design-input-invalid"
            type="email"
            defaultValue={t('invalidValue')}
            aria-invalid="true"
            aria-describedby="design-input-invalid-error"
          />
          <p id="design-input-invalid-error" className="text-sm text-destructive">
            {t('invalidMessage')}
          </p>
        </div>
      </div>
    </DesignSection>
  );
}
