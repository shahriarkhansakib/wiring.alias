import { CircleHelp } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DesignSection } from './design-section';
import { ToastDemo } from './toast-demo';

/** A confirm Dialog, a Tooltip on an icon button and a toast trigger. */
export async function OverlaysSection() {
  const t = await getTranslations('design.overlays');

  return (
    <DesignSection id="overlays" title={t('title')} howToUse={t('howToUse')}>
      <div className="flex flex-wrap items-center gap-3">
        <Dialog>
          <DialogTrigger asChild>
            <Button>{t('dialogTrigger')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('dialogTitle')}</DialogTitle>
              <DialogDescription>{t('dialogDescription')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">{t('dialogCancel')}</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button>{t('dialogConfirm')}</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('tooltipTrigger')}>
              <CircleHelp aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('tooltipText')}</TooltipContent>
        </Tooltip>
        <ToastDemo />
      </div>
    </DesignSection>
  );
}
