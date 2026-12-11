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
  /** Consecutive message from the same sender: omits repeated avatar and header line. */
  grouped?: boolean;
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
 * One chat message. `system` messages ("Afridi took over the conversation") are a centred event
 * pill between two hairlines, not a bubble. The other side's messages have an avatar and a bordered
 * card bubble; my side's messages sit at the end on a filled bubble with no avatar. `ai` and
 * `staff` look different (a bot avatar and an "AI" tag, or a person avatar and the staff member's
 * name), because the operator inbox depends on telling them apart.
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
  grouped = false,
}: ChatBubbleProps) {
  const t = useTranslations('chatBubble');
  const format = useFormatter();
  const date = parseSentAt(sentAt);
  const time = date ? (
    <time dateTime={sentAt}>{format.dateTime(date, { hour: 'numeric', minute: '2-digit' })}</time>
  ) : null;

  if (author === 'system') {
    return (
      <div data-author="system" className="flex items-center gap-3 py-1">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        <p className="max-w-[80%] rounded-full bg-muted px-3 py-1 text-center text-xs wrap-anywhere text-muted-foreground">
          {text}
          {time ? (
            <>
              <span aria-hidden="true"> · </span>
              {time}
            </>
          ) : null}
        </p>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
    );
  }

  const ownSide = isOwnSide(author, viewer);
  const AvatarIcon = author === 'ai' ? Bot : UserRound;
  const isStaffOwn = ownSide && author === 'staff';

  return (
    <div
      data-author={author}
      data-side={ownSide ? 'end' : 'start'}
      className={cn('flex min-w-0 gap-2.5', ownSide ? 'flex-row-reverse' : 'flex-row')}
    >
      {ownSide ? null : grouped ? (
        <span aria-hidden="true" className="w-7 shrink-0" />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            'mt-5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border',
            author === 'ai' ? 'bg-muted text-foreground' : 'bg-card text-muted-foreground',
          )}
        >
          <AvatarIcon className="size-3.5" />
        </span>
      )}
      <div
        className={cn('flex min-w-0 flex-1 flex-col gap-1', ownSide ? 'items-end' : 'items-start')}
      >
        {grouped ? null : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {/* On my side there is no avatar, so the header keeps the AI / staff icon (staff view). */}
            {ownSide && author !== 'client' ? (
              <AvatarIcon aria-hidden="true" className="size-3.5" />
            ) : null}
            <span className="font-medium text-foreground">{authorName}</span>
            {author === 'ai' ? (
              <span className="rounded-sm border border-border px-1 font-medium">{t('ai')}</span>
            ) : null}
            {time}
          </p>
        )}
        <p
          className={cn(
            'max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere sm:max-w-lg',
            isStaffOwn
              ? 'rounded-2xl rounded-tr-md border border-primary/30 bg-primary/15 text-foreground'
              : ownSide
                ? 'rounded-2xl rounded-tr-md border border-border bg-secondary text-secondary-foreground'
                : 'rounded-2xl rounded-tl-md border border-border bg-card text-card-foreground',
          )}
        >
          {text}
        </p>
      </div>
    </div>
  );
}
