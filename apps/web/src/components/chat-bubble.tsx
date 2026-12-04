import type { MessageAuthor } from '@alias/contracts';
import { Bot, UserRound } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/** Who is reading the conversation: the client (client area) or Alias staff (operator inbox). */
export type ChatViewer = 'client' | 'staff';

type ChatBubbleProps = {
  author: MessageAuthor;
  /** The author's display name, already translated where needed ("Nusrat Ahmed", "Alias"). */
  authorName: string;
  /**
   * When the message was sent: an ISO 8601 string **with an offset** (`2026-03-14T09:05:00Z` or
   * `…+06:00`), the shape fixtures and storage use. A string without one would be read as each
   * runtime's local time, so it is treated as invalid and no time is shown.
   */
  sentAt: string;
  /** Plain text. Line breaks are kept; HTML is shown as text, never rendered. */
  text: string;
  /** Whose side is "mine". Defaults to the client area. */
  viewer?: ChatViewer;
};

/**
 * Is this message from the viewer's own side? The client's side is the client; Alias's side is
 * the AI and staff (both speak for Alias). My side's messages sit at the end, the other side's
 * at the start, as in every messaging product.
 */
function isOwnSide(author: MessageAuthor, viewer: ChatViewer): boolean {
  return viewer === 'client' ? author === 'client' : author === 'ai' || author === 'staff';
}

/** Ends in `Z` or a `±hh:mm` offset, so every runtime reads the same instant. */
const HAS_OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Parses an ISO 8601 string with an offset. Anything else gives `null`, so the bubble shows no
 * time rather than a wrong one (or a server/browser mismatch).
 */
function parseSentAt(sentAt: string): Date | null {
  if (!HAS_OFFSET.test(sentAt)) return null;
  const date = new Date(sentAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * One chat message. `system` messages ("Afridi took over the conversation") are a centred, muted
 * line, not a bubble. `ai` and `staff` look different (a bot icon and an "AI" tag, or a person
 * icon and the staff member's name), because the operator inbox depends on telling them apart.
 *
 * The time is formatted with next-intl in the Asia/Dhaka time zone (src/i18n/request.ts), so the
 * server and the browser print the same text. Works in server and client components.
 */
export function ChatBubble({
  author,
  authorName,
  sentAt,
  text,
  viewer = 'client',
}: ChatBubbleProps) {
  const t = useTranslations('chatBubble');
  const format = useFormatter();
  const date = parseSentAt(sentAt);
  const time = date ? (
    <time dateTime={sentAt}>{format.dateTime(date, { hour: 'numeric', minute: '2-digit' })}</time>
  ) : null;

  if (author === 'system') {
    return (
      <p
        data-author="system"
        className="mx-auto max-w-prose px-4 text-center text-xs wrap-anywhere text-muted-foreground"
      >
        {text}
        {time ? (
          <>
            <span aria-hidden="true"> · </span>
            {time}
          </>
        ) : null}
      </p>
    );
  }

  const ownSide = isOwnSide(author, viewer);

  return (
    <div
      data-author={author}
      data-side={ownSide ? 'end' : 'start'}
      className={cn('flex min-w-0 flex-col gap-1', ownSide ? 'items-end' : 'items-start')}
    >
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {author === 'ai' ? <Bot aria-hidden="true" className="size-3.5" /> : null}
        {author === 'staff' ? <UserRound aria-hidden="true" className="size-3.5" /> : null}
        <span className="font-medium text-foreground">{authorName}</span>
        {author === 'ai' ? (
          <span className="rounded-sm border px-1 font-medium">{t('ai')}</span>
        ) : null}
        {time}
      </p>
      <p
        className={cn(
          'max-w-[85%] rounded-xl px-3 py-2 text-base whitespace-pre-wrap wrap-anywhere sm:max-w-md',
          ownSide ? 'bg-muted text-foreground' : 'border bg-card text-card-foreground',
        )}
      >
        {text}
      </p>
    </div>
  );
}
