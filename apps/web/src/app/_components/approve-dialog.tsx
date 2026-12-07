'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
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

type ApproveDialogProps = {
  /** The primary button's text ("Approve → send to client"). Every text arrives translated. */
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  /** The toast after the approval. */
  doneMessage: string;
  /** The toast when the approval fails; the dialog stays open to try again. */
  errorMessage: string;
  onApprove: () => Promise<void>;
};

/**
 * A staff approval (brief review, planner): the view's one primary button opens a confirm
 * `Dialog`; confirming runs `onApprove`, closes it and shows a toast. An admin-panel screen part,
 * not a catalogue component.
 */
export function ApproveDialog({
  label,
  title,
  description,
  confirmLabel,
  doneMessage,
  errorMessage,
  onApprove,
}: ApproveDialogProps) {
  const t = useTranslations('adminLabels');
  const [open, setOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  async function approve() {
    setApproving(true);
    try {
      await onApprove();
      setOpen(false);
      toast.success(doneMessage);
    } catch {
      toast.error(errorMessage);
    } finally {
      setApproving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('approveCancel')}</Button>
          </DialogClose>
          <Button loading={approving} onClick={approve}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
