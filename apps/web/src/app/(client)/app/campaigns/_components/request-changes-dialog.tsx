'use client';

import { useTranslations } from 'next-intl';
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

/**
 * Request changes on the brief (D6), the view's secondary action: a `Dialog` with a **required**
 * comment. An empty (or spaces-only) comment shows a message under the field and sends nothing.
 * Submitting invokes `onSubmit` to close this version as `changes_requested` and create a new
 * version for staff review.
 */
export function RequestChangesDialog({
  namespace = 'clientBrief.requestChanges',
  disableWhenBlank = false,
  onErrorMessage,
  onSubmit,
}: {
  namespace?:
    | 'clientBrief.requestChanges'
    | 'clientCreatives.requestChanges'
    | 'clientPlan.requestChanges';
  disableWhenBlank?: boolean;
  onErrorMessage?: (error: unknown) => string | null;
  onSubmit: (comment: string) => Promise<void>;
}) {
  const t = useTranslations(namespace);
  const fieldId = useId();
  const errorId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const sendingRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [showRequired, setShowRequired] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submitDisabled = Boolean(disableWhenBlank && comment.trim() === '');

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setShowRequired(false);
      setSubmitError(null);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingRef.current) return;
    const text = comment.trim();
    if (text === '') {
      setShowRequired(true);
      fieldRef.current?.focus();
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setSubmitError(null);
    try {
      await onSubmit(text);
      setOpen(false);
      setComment('');
      toast.success(t('sent'));
    } catch (error) {
      const msg = onErrorMessage?.(error) ?? null;
      if (msg) {
        setSubmitError(msg);
      }
      toast.error(msg ?? t('error'));
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{t('open')}</Button>
      </DialogTrigger>
      <DialogContent>
        {/* noValidate: the message below replaces the browser's own bubble, in our words. */}
        <form noValidate onSubmit={send} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId}>{t('label')}</Label>
            <Textarea
              id={fieldId}
              ref={fieldRef}
              required
              value={comment}
              placeholder={t('placeholder')}
              aria-invalid={showRequired || undefined}
              aria-describedby={showRequired ? errorId : undefined}
              onChange={(event) => {
                setComment(event.target.value);
                setSubmitError(null);
                if (event.target.value.trim() !== '') setShowRequired(false);
              }}
            />
            {showRequired ? (
              <p id={errorId} className="text-sm text-destructive">
                {t('required')}
              </p>
            ) : null}
            {submitError ? (
              <p role="alert" className="text-sm text-destructive">
                {submitError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" loading={sending} disabled={submitDisabled}>
              {t('send')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
