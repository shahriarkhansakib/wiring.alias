'use client';

import { ArrowUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, type KeyboardEvent, type RefObject, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type ChatComposerProps = {
  /** The message field's accessible name ("Message Alias"), already translated. Visually hidden. */
  label: string;
  placeholder?: string;
  /**
   * Sends the message (already trimmed). The text is cleared once this resolves. If it throws,
   * the text stays so the person can try again; showing the error is the screen's job.
   */
  onSend: (text: string) => Promise<void> | void;
  /** When set, the composer is disabled and this reason is shown under it (and announced). */
  disabledReason?: string;
  /** A draft to start with (a restored draft; `/design` shows a long one). */
  defaultValue?: string;
  /**
   * The message field, for a screen that moves focus to it (after a quick reply replaced the
   * button that had focus).
   */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
  className?: string;
};

/**
 * The chat's message box: a `Textarea` and **Send**.
 *
 * - Enter sends; Shift+Enter adds a new line.
 * - Enter while an IME is composing (Bangla, Japanese…) only confirms the composition, never sends.
 * - A message of only spaces or new lines can't be sent.
 * - While `onSend` runs, Send shows its loading state and a second send is ignored. The field
 *   stays editable: a draft typed meanwhile is kept when the sent text is cleared.
 */
export function ChatComposer({
  label,
  placeholder,
  onSend,
  disabledReason,
  defaultValue = '',
  fieldRef: givenFieldRef,
  className,
}: ChatComposerProps) {
  const t = useTranslations('chatComposer');
  const fieldId = useId();
  const reasonId = useId();
  const ownFieldRef = useRef<HTMLTextAreaElement>(null);
  const fieldRef = givenFieldRef ?? ownFieldRef;
  const [text, setText] = useState(defaultValue);
  const [sending, setSending] = useState(false);
  // State updates are not visible until the next render, so a ref stops a double send at once.
  const sendingRef = useRef(false);

  const disabled = disabledReason !== undefined;
  const message = text.trim();
  const canSend = !disabled && message.length > 0;

  async function send() {
    if (!canSend || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      await onSend(message);
      // `onSend` can take a while (the AI "typing"). Clear only what was sent, never a new draft.
      setText((current) => (current.trim() === message ? '' : current));
    } catch {
      // Keep the text: the screen shows what went wrong.
    } finally {
      sendingRef.current = false;
      setSending(false);
      // A click on Send leaves focus on a button that is now disabled; bring it back to the field.
      fieldRef.current?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    // keyCode 229 is what browsers report for a key the IME handles (Safari sends no isComposing).
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    void send();
  }

  return (
    <form onSubmit={handleSubmit} className={cn('flex flex-col gap-2', className)}>
      <Label htmlFor={fieldId} className="sr-only">
        {label}
      </Label>
      <div className="flex items-end gap-2 rounded-3xl border border-input bg-card py-1.5 pr-1.5 pl-4 shadow-sm transition-colors focus-within:border-ring focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring has-[textarea:disabled]:bg-muted has-[textarea:disabled]:opacity-60">
        <Textarea
          ref={fieldRef}
          id={fieldId}
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          aria-describedby={disabled ? reasonId : undefined}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          className="max-h-40 min-h-9 resize-none border-0 bg-transparent px-0 py-1.5 focus-visible:outline-0 disabled:bg-transparent disabled:opacity-100"
        />
        <Button
          type="submit"
          size="icon"
          loading={sending}
          disabled={!canSend && !sending}
          aria-describedby={disabled ? reasonId : undefined}
          className="size-9 shrink-0 rounded-full"
        >
          <ArrowUp aria-hidden="true" className="size-4" />
          <span className="sr-only">{t('send')}</span>
        </Button>
      </div>
      {disabled ? (
        <p id={reasonId} className="text-sm text-muted-foreground">
          {disabledReason}
        </p>
      ) : null}
    </form>
  );
}
