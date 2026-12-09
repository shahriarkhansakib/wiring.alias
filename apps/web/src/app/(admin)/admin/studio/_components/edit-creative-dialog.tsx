'use client';

import {
  type CallToAction,
  CallToActionSchema,
  type Creative,
  type CreativeTextAlign,
  CreativeTextAlignSchema,
} from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { CreativePreview } from '@/components/creative-preview';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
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
import { updateCreative } from '@/lib/data/creatives';

type EditCreativeDialogProps = {
  runId: string;
  creative: Creative;
};

/**
 * Staff copy and layout controls for a single creative while its set is in `staff_review`.
 * Uses a secondary outline trigger so `Approve -> send to client` remains the only primary button.
 */
export function EditCreativeDialog({ runId, creative }: EditCreativeDialogProps) {
  const t = useTranslations('adminStudio');
  const tPreview = useTranslations('creativePreview');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [headline, setHeadline] = useState(creative.headline);
  const [primaryText, setPrimaryText] = useState(creative.primaryText);
  const [callToAction, setCallToAction] = useState<CallToAction>(creative.callToAction);
  const [textAlign, setTextAlign] = useState<CreativeTextAlign>(creative.textAlign ?? 'left');
  const [scrim, setScrim] = useState(creative.scrim ?? false);
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setHeadline(creative.headline);
      setPrimaryText(creative.primaryText);
      setCallToAction(creative.callToAction);
      setTextAlign(creative.textAlign ?? 'left');
      setScrim(creative.scrim ?? false);
      setValidationError(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!headline.trim() || !primaryText.trim()) {
      setValidationError(t('blankError'));
      return;
    }
    setValidationError(null);
    setSaving(true);
    try {
      await updateCreative({
        runId,
        creativeId: creative.id,
        headline,
        primaryText,
        callToAction,
        textAlign,
        scrim,
      });
      setOpen(false);
      toast.success(t('saved'));
    } catch {
      toast.error(t('saveError'));
    } finally {
      setSaving(false);
    }
  }

  const draftCreative: Creative = {
    ...creative,
    headline: headline.trim() || creative.headline,
    primaryText: primaryText.trim() || creative.primaryText,
    callToAction,
    textAlign,
    scrim,
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full">
          {t('editButton')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('editTitle')}</DialogTitle>
          <DialogDescription>
            {t('editDescription', { placement: creative.placement })}
          </DialogDescription>
        </DialogHeader>
        <form id={formId} noValidate onSubmit={handleSubmit} className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-headline`}>{t('headlineLabel')}</Label>
              <Input
                id={`${formId}-headline`}
                value={headline}
                onChange={(event) => setHeadline(event.target.value)}
                aria-invalid={validationError && !headline.trim() ? 'true' : undefined}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-primary`}>{t('primaryTextLabel')}</Label>
              <Textarea
                id={`${formId}-primary`}
                rows={4}
                value={primaryText}
                onChange={(event) => setPrimaryText(event.target.value)}
                aria-invalid={validationError && !primaryText.trim() ? 'true' : undefined}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-cta`}>{t('callToActionLabel')}</Label>
              <Select
                value={callToAction}
                onValueChange={(value) => setCallToAction(value as CallToAction)}
              >
                <SelectTrigger id={`${formId}-cta`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CallToActionSchema.options.map((action) => (
                    <SelectItem key={action} value={action}>
                      {tPreview('callToAction', { action })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-align`}>{t('textAlignLabel')}</Label>
              <Select
                value={textAlign}
                onValueChange={(value) => setTextAlign(value as CreativeTextAlign)}
              >
                <SelectTrigger id={`${formId}-align`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CreativeTextAlignSchema.options.map((align) => (
                    <SelectItem key={align} value={align}>
                      {t(`textAlign.${align}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor={`${formId}-scrim`}>{t('scrimLabel')}</Label>
                <p className="text-xs text-muted-foreground">{t('scrimDescription')}</p>
              </div>
              <Switch id={`${formId}-scrim`} checked={scrim} onCheckedChange={setScrim} />
            </div>

            {validationError ? (
              <p role="alert" className="text-sm text-destructive">
                {validationError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <CreativePreview creative={draftCreative} />
          </div>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('cancel')}</Button>
          </DialogClose>
          <Button type="submit" form={formId} loading={saving}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
