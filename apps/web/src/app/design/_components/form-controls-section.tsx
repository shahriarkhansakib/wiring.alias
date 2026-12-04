import { getTranslations } from 'next-intl/server';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DesignSection } from './design-section';

const STATUSES = [
  'draft',
  'staff_review',
  'client_review',
  'changes_requested',
  'approved',
] as const;

/** Textarea, Switch and Select, each with its Label, in their normal and disabled states. */
export async function FormControlsSection() {
  const t = await getTranslations('design.formControls');
  const status = await getTranslations('approvalStatus');

  return (
    <DesignSection id="form-controls" title={t('title')} howToUse={t('howToUse')}>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="design-textarea">{t('textareaLabel')}</Label>
          <Textarea id="design-textarea" placeholder={t('textareaPlaceholder')} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="design-textarea-disabled">{t('textareaDisabledLabel')}</Label>
          <Textarea id="design-textarea-disabled" disabled />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Switch id="design-switch-off" />
          <Label htmlFor="design-switch-off">{t('switchOff')}</Label>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="design-switch-on" defaultChecked />
          <Label htmlFor="design-switch-on">{t('switchOn')}</Label>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="design-switch-disabled" disabled />
          <Label htmlFor="design-switch-disabled">{t('switchDisabled')}</Label>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="design-select">{t('selectLabel')}</Label>
        <Select>
          <SelectTrigger id="design-select" className="w-56">
            <SelectValue placeholder={t('selectPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {status(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </DesignSection>
  );
}
