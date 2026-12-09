'use client';

import { type FormEvent, useId, useRef, useState } from 'react';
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

type RequestOutputChangesDialogProps = {
  openLabel: string;
  title: string;
  description: string;
  fieldLabel: string;
  placeholder: string;
  requiredMessage: string;
  cancelLabel: string;
  sendLabel: string;
  sentMessage: string;
  errorMessage: string;
  onSubmit: (comment: string) => Promise<void>;
  /** Optional prefix prepended to the comment (e.g., a selected creative headline). */
  prefix?: string;
};

/**
 * Reusable secondary-action dialog for requesting changes on a client output (brief, plan, or
 * creative set) with a required comment.
 */
export function RequestOutputChangesDialog({
  openLabel,
  title,
  description,
  fieldLabel,
  placeholder,
  requiredMessage,
  cancelLabel,
  sendLabel,
  sentMessage,
  errorMessage,
  onSubmit,
  prefix,
}: RequestOutputChangesDialogProps) {
  const fieldId = useId();
  const errorId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [showRequired, setShowRequired] = useState(false);
  const [sending, setSending] = useState(false);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setShowRequired(false);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = comment.trim();
    if (text === '') {
      setShowRequired(true);
      fieldRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      const fullComment = prefix ? `${prefix}: ${text}` : text;
      await onSubmit(fullComment);
      setOpen(false);
      setComment('');
      toast.success(sentMessage);
    } catch {
      toast.error(errorMessage);
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{openLabel}</Button>
      </DialogTrigger>
      <DialogContent>
        <form noValidate onSubmit={send} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId}>{fieldLabel}</Label>
            <Textarea
              id={fieldId}
              ref={fieldRef}
              required
              value={comment}
              placeholder={placeholder}
              aria-invalid={showRequired || undefined}
              aria-describedby={showRequired ? errorId : undefined}
              onChange={(event) => {
                setComment(event.target.value);
                if (event.target.value.trim() !== '') setShowRequired(false);
              }}
            />
            {showRequired ? (
              <p id={errorId} className="text-sm text-destructive">
                {requiredMessage}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {cancelLabel}
              </Button>
            </DialogClose>
            <Button type="submit" loading={sending}>
              {sendLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
