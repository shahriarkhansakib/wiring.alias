'use client';

import type { Creative } from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { regenerateCreative } from '@/lib/data/creatives';

type RegenerateCreativeDialogProps = {
  runId: string;
  creative: Creative;
};

/**
 * Staff regeneration controls for a single creative while its set is in `staff_review`.
 * Uses a secondary outline trigger so `Approve -> send to client` remains the only primary button.
 */
export function RegenerateCreativeDialog({ runId, creative }: RegenerateCreativeDialogProps) {
  const t = useTranslations('adminStudio');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [feedback, setFeedback] = useState('');

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setFeedback('');
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setRegenerating(true);
    try {
      await regenerateCreative({
        runId,
        creativeId: creative.id,
        feedback: feedback.trim() || undefined,
      });
      setOpen(false);
      toast.success(t('regenerated'));
    } catch {
      toast.error(t('regenerateError'));
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full">
          {t('regenerateButton')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('regenerateTitle')}</DialogTitle>
          <DialogDescription>
            {t('regenerateDescription', { placement: creative.placement })}
          </DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-feedback`}>{t('feedbackLabel')}</Label>
            <Textarea
              id={`${formId}-feedback`}
              rows={3}
              placeholder={t('feedbackPlaceholder')}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
            />
          </div>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('cancel')}</Button>
          </DialogClose>
          <Button type="submit" form={formId} loading={regenerating}>
            {regenerating ? t('regenerating') : t('regenerateConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
