'use client';

import type { CheckpointId } from '@alias/contracts';
import { RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CHECKPOINT_IDS, resetDemo } from '@/lib/data/checkpoints';

/**
 * **Reset demo** (Q3): pick a checkpoint (default `start`), confirm in a `Dialog`, and the demo is
 * replaced by it in every tab, keeping whoever is viewing signed in. The reset state is saved, so
 * it survives a reload; the `Select` itself starts at `start` again ("remember the last
 * checkpoint" is a Later item in the map).
 */
export function ResetDemoControl() {
  const t = useTranslations('demoToolbar');
  const triggerId = useId();
  const [checkpoint, setCheckpoint] = useState<CheckpointId>('start');
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const checkpointName = t(`checkpoints.${checkpoint}`);

  async function confirmReset() {
    setResetting(true);
    try {
      await resetDemo(checkpoint);
      setOpen(false);
      toast.success(t('resetDone', { checkpoint: checkpointName }));
    } catch {
      toast.error(t('resetFailed'));
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label htmlFor={triggerId} className="text-xs font-normal">
        {t('checkpoint')}
      </Label>
      <Select
        value={checkpoint}
        onValueChange={(value) => {
          const picked = CHECKPOINT_IDS.find((id) => id === value);
          if (picked) setCheckpoint(picked);
        }}
      >
        <SelectTrigger id={triggerId} className="bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CHECKPOINT_IDS.map((id) => (
            <SelectItem key={id} value={id}>
              {t(`checkpoints.${id}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="bg-background">
            <RotateCcw aria-hidden="true" />
            {t('reset')}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('confirmTitle')}</DialogTitle>
            <DialogDescription>
              {t('confirmDescription', { checkpoint: checkpointName })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('cancel')}</Button>
            </DialogClose>
            <Button loading={resetting} onClick={confirmReset}>
              {t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
