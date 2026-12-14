'use client';

import { ArrowUp, Paperclip, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
  useId,
  useRef,
  useState,
} from 'react';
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
  /** Controlled draft value; when omitted, the composer manages its own draft from `defaultValue`. */
  value?: string;
  /** Called when the draft changes (both typed edits and clearing on send). */
  onValueChange?: (next: string) => void;
  /** A draft to start with when uncontrolled (a restored draft; `/design` shows a long one). */
  defaultValue?: string;
  /**
   * The message field, for a screen that moves focus to it (after a quick reply replaced the
   * button that had focus).
   */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
  /** Shows a simulated image/file attachment button for client chats. */
  allowAttachments?: boolean;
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
  value: controlledValue,
  onValueChange,
  defaultValue = '',
  fieldRef: givenFieldRef,
  allowAttachments = false,
  className,
}: ChatComposerProps) {
  const t = useTranslations('chatComposer');
  const fieldId = useId();
  const reasonId = useId();
  const ownFieldRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fieldRef = givenFieldRef ?? ownFieldRef;
  const isControlled = controlledValue !== undefined;
  const [uncontrolledText, setUncontrolledText] = useState(defaultValue);
  const text = isControlled ? controlledValue : uncontrolledText;
  const latestTextRef = useRef(text);
  latestTextRef.current = text;
  const [attachment, setAttachment] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // State updates are not visible until the next render, so a ref stops a double send at once.
  const sendingRef = useRef(false);

  const disabled = disabledReason !== undefined;
  const message = text.trim();
  const payload = attachment
    ? message.length > 0
      ? `${message}\n[${t('attached', { name: attachment })}]`
      : `[${t('attached', { name: attachment })}]`
    : message;
  const canSend = !disabled && payload.length > 0;

  function handleTextChange(next: string) {
    latestTextRef.current = next;
    if (!isControlled) {
      setUncontrolledText(next);
    }
    onValueChange?.(next);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) setAttachment(file.name);
    event.target.value = '';
  }

  async function send() {
    if (!canSend || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    const sentText = message;
    try {
      await onSend(payload);
      // `onSend` can take a while (the AI "typing"). Clear only what was sent, never a new draft.
      if (isControlled) {
        if (latestTextRef.current.trim() === sentText) {
          onValueChange?.('');
        }
      } else {
        setUncontrolledText((current) => (current.trim() === sentText ? '' : current));
      }
      setAttachment(null);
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
      {attachment ? (
        <div className="flex items-center gap-2 self-start rounded-full border border-border bg-muted px-3 py-1 text-xs text-foreground">
          <Paperclip aria-hidden="true" className="size-3.5 text-muted-foreground" />
          <span className="max-w-48 truncate">{attachment}</span>
          <button
            type="button"
            onClick={() => setAttachment(null)}
            aria-label={t('removeAttachment')}
            className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        </div>
      ) : null}
      <div className="flex items-end gap-2 rounded-3xl border border-input bg-card py-1.5 pr-1.5 pl-4 shadow-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25 has-[textarea:disabled]:bg-muted has-[textarea:disabled]:opacity-60">
        {allowAttachments ? (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-hidden="true"
              onChange={handleFileChange}
              className="sr-only"
              tabIndex={-1}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label={t('attach')}
              onClick={() => fileInputRef.current?.click()}
              className="-ml-2 size-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            >
              <Paperclip aria-hidden="true" className="size-4" />
            </Button>
          </>
        ) : null}
        <Textarea
          ref={fieldRef}
          id={fieldId}
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          aria-describedby={disabled ? reasonId : undefined}
          onChange={(event) => handleTextChange(event.target.value)}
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
