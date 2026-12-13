import type { ConversationChannel } from '@alias/contracts';
import { Globe, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

type ChannelIconProps = {
  channel: ConversationChannel | 'all';
  className?: string;
};

/**
 * Monochrome channel icon inheriting `currentColor` from its parent: lucide `Inbox` / `Globe` for
 * `all` / `website`, and custom monochrome inline SVG glyphs for `whatsapp`, `messenger`, and
 * `instagram`.
 */
export function ChannelIcon({ channel, className }: ChannelIconProps) {
  switch (channel) {
    case 'all':
      return <Inbox aria-hidden="true" className={className} />;
    case 'website':
      return <Globe aria-hidden="true" className={className} />;
    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          data-slot="channel-instagram-glyph"
          className={cn('size-4 shrink-0', className)}
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M17.25 6.75h.01" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn('size-4 shrink-0', className)}
        >
          <path d="M12 3a9 9 0 0 0-7.79 13.5L3 21l4.65-1.22A9 9 0 1 0 12 3Z" />
          <path d="M9.5 8.8c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.1-.2.3 0 .5.4.8 1.1 1.5 1.9 1.9.2.1.4 0 .5-.1l.5-.4c.2-.1.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3 0 .6-.5.8-.5.2-1.6.4-3.2-.3-1.7-.7-3-2-3.7-3.7-.7-1.6-.5-2.7-.3-3.2Z" />
        </svg>
      );
    case 'messenger':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn('size-4 shrink-0', className)}
        >
          <path d="M12 3C7.03 3 3 6.72 3 11.3c0 2.61 1.3 4.94 3.35 6.46V21l3.06-1.68c.82.23 1.69.35 2.59.35 4.97 0 9-3.72 9-8.37S16.97 3 12 3Z" />
          <path d="m7.5 13.5 3.3-3.5 2.4 2.1 3.3-2.1-3.3 3.5-2.4-2.1-3.3 2.1Z" />
        </svg>
      );
  }
}
